package com.jexis.jexis_backend.auth.application.useCases;

import com.jexis.jexis_backend.auth.application.dto.AuthUser;
import com.jexis.jexis_backend.support.TicketService;
import com.jexis.jexis_backend.auth.application.security.*;
import com.jexis.jexis_backend.auth.domain.entities.*;
import com.jexis.jexis_backend.auth.domain.exception.TwoFactorException;
import com.jexis.jexis_backend.auth.infrastructure.*;
import com.jexis.jexis_backend.auth.infrastructure.security.SecretEncryptionService;
import com.jexis.jexis_backend.common.hashUtils.HashUtils;
import com.jexis.jexis_backend.user.domain.enums.UserRole;
import org.springframework.security.access.AccessDeniedException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.bouncycastle.util.encoders.Base32;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional
public class ManageTwoFactorUseCase {
    private final TwoFactorService mfa;
    private final TotpService totp;
    private final SecretEncryptionService encryption;
    private final UserTwoFactorRepository factors;
    private final RecoveryCodeRepository codes;
    private final TwoFactorChallengeRepository challenges;
    private final AuthSessionRepository sessions;

    private final TicketService tickets;

    public record Status(boolean enabled, Instant enabledAt, long remaining, boolean recovered) {}
    public record Setup(String challengeId, String uri, String secret) {}
    public record RecoveryCodes(List<String> codes) {}

    private boolean recovered(AuthSession session) {
        return session.getRecoveryUntil() != null && session.getRecoveryUntil().isAfter(Instant.now());
    }

    @Transactional(readOnly = true)
    public Status status(AuthUser user) {
        var factor = factors.findById(user.id());
        boolean recovery = sessions.findActive(user.sessionId(), user.id(), Instant.now())
                .map(this::recovered).orElse(false);
        return new Status(factor.isPresent(), factor.map(UserTwoFactor::getEnabledAt).orElse(null),
                codes.countByUserIdAndUsedAtIsNull(user.id()), recovery);
    }

    public Setup setup(AuthUser user, String password, String code) {
        mfa.throttle(user.id());
        var session = mfa.lockSession(user);
        mfa.password(session.getUser(), password);
        if (mfa.enabled(user.id()) && !recovered(session)) mfa.verify(user.id(), code);

        byte[] secret = mfa.randomBytes(20);
        String encoded = Base32.toBase32String(secret);
        String label = URLEncoder.encode(session.getUser().getEmail(), StandardCharsets.UTF_8).replace("+", "%20");
        String uri = "otpauth://totp/Jexis:" + label + "?secret=" + encoded
                + "&issuer=Jexis&algorithm=SHA1&digits=6&period=30";
        challenges.deleteByUserIdAndPurpose(user.id(), "SETUP");
        String token = mfa.issue(user.id(), user.sessionId(), "SETUP", null, encryption.encrypt(user.id(), secret));
        return new Setup(token, uri, encoded);
    }

    @Transactional(noRollbackFor = TwoFactorException.class)
    public RecoveryCodes confirm(AuthUser user, String token, String code) {
        mfa.throttle(user.id());
        var session = mfa.lockSession(user);
        var challenge = mfa.require(user.id(), user.sessionId(), token, false);
        if (!"SETUP".equals(challenge.getPurpose())) throw TwoFactorException.expired();
        var factor = factors.findById(user.id()).orElseGet(UserTwoFactor::new);
        mfa.attempt(challenge, () -> factor.setLastUsedTimeStep(totp.verify(
                encryption.decrypt(user.id(), challenge.getPendingSecret()), code, -1, Instant.now())));
        factor.setUserId(user.id());
        factor.setEncryptedSecret(challenge.getPendingSecret());
        factor.setEnabledAt(Instant.now());
        factors.save(factor);
        invalidate(session);
        return generate(user.id());
    }

    public RecoveryCodes regenerate(AuthUser user, String password, String code) {
        authorizeChange(user, password, code);
        return generate(user.id());
    }

    public void disable(AuthUser user, String password, String code) {
        authorizeChange(user, password, code);
        // Role changes revoke the session checked under the same lock in authorizeChange.
        if (user.roles().contains(UserRole.ACCESS_MANAGER))
            throw new AccessDeniedException("Replace the access manager factor instead");
        if (user.roles().contains(UserRole.SUPPORT)) tickets.releaseAll(user.id());
        factors.deleteById(user.id());
    }

    private void authorizeChange(AuthUser user, String password, String code) {
        mfa.throttle(user.id());
        var session = mfa.lockSession(user);
        mfa.password(session.getUser(), password);
        mfa.verify(user.id(), code);
        invalidate(session);
    }

    private void invalidate(AuthSession session) {
        UUID id = session.getUser().getId();
        session.setTotpVerified(false);
        session.setRecoveryUntil(null);
        codes.deleteByUserId(id);
        challenges.deleteByUserId(id);
        sessions.revokeOthers(id, session.getId(), Instant.now());
    }

    private RecoveryCodes generate(UUID userId) {
        var result = new ArrayList<String>();
        for (int i = 0; i < 10; i++) {
            String raw = Base32.toBase32String(mfa.randomBytes(10));
            codes.save(new RecoveryCode(userId, HashUtils.sha256(raw)));
            result.add(String.join("-", raw.substring(0, 4), raw.substring(4, 8),
                    raw.substring(8, 12), raw.substring(12)));
        }
        return new RecoveryCodes(result);
    }
}
