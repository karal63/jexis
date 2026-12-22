package com.jexis.jexis_backend.auth.application.security;

import com.jexis.jexis_backend.auth.application.dto.AuthUser;
import com.jexis.jexis_backend.auth.domain.entities.*;
import com.jexis.jexis_backend.auth.domain.exception.*;
import com.jexis.jexis_backend.auth.infrastructure.*;
import com.jexis.jexis_backend.auth.infrastructure.security.SecretEncryptionService;
import com.jexis.jexis_backend.common.hashUtils.HashUtils;
import com.jexis.jexis_backend.common.ratelimit.RateLimitService;
import com.jexis.jexis_backend.user.domain.entities.User;
import com.jexis.jexis_backend.user.infrastructure.UserRepository;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.argon2.Argon2PasswordEncoder;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class TwoFactorService {
    private final UserRepository users;
    private final AuthSessionRepository sessions;
    private final UserTwoFactorRepository factors;
    private final TwoFactorChallengeRepository challenges;
    private final RateLimitService limits;
    private final TotpService totp;
    private final SecretEncryptionService encryption;
    private final SecureRandom random = new SecureRandom();
    private final Argon2PasswordEncoder passwords = Argon2PasswordEncoder.defaultsForSpringSecurity_v5_8();

    // All credential mutations lock the user first, including login, reset and session revocation.
    public User lock(UUID id) {
        return users.findForSessionUpdate(id).orElseThrow(TwoFactorException::expired);
    }

    public AuthSession lockSession(AuthUser principal) {
        lock(principal.id());
        return sessions.findActive(principal.sessionId(), principal.id(), Instant.now())
                .orElseThrow(TwoFactorException::expired);
    }

    public void throttle(UUID id) {
        limits.check("mfa-user", id.toString());
    }

    public void password(User user, String password) {
        if (password == null || password.length() > 128 || !passwords.matches(password, user.getPassword()))
            throw new TwoFactorException("MFA_PASSWORD");
    }

    public boolean enabled(UUID id) {
        return factors.existsById(id);
    }

    public Set<UUID> enabledUserIds(Collection<UUID> userIds) {
        return userIds.isEmpty() ? Set.of() : factors.findEnabledUserIds(userIds);
    }

    public void verify(UUID id, String code) {
        var factor = factors.findById(id).orElseThrow(TwoFactorException::expired);
        long step = totp.verify(encryption.decrypt(id, factor.getEncryptedSecret()), code,
                factor.getLastUsedTimeStep(), Instant.now());
        factor.setLastUsedTimeStep(step);
    }

    public byte[] randomBytes(int length) {
        byte[] bytes = new byte[length];
        random.nextBytes(bytes);
        return bytes;
    }

    public String issue(UUID userId, UUID sessionId, String purpose, String operation, byte[] pendingSecret) {
        limits.check("mfa-challenge", userId.toString());
        challenges.purge(Instant.now());
        var challenge = new TwoFactorChallenge();
        challenge.setUserId(userId);
        challenge.setSessionId(sessionId);
        challenge.setPurpose(purpose);
        challenge.setPendingSecret(pendingSecret);
        challenge.setExpiresAt(Instant.now().plusSeconds(300));
        String token = rotate(challenge);
        // The browser holds the random salt. Even password-bearing bodies leave no reusable digest.
        if (operation != null) challenge.setOperationHash(HashUtils.sha256(token + operation));
        challenges.save(challenge);
        return token;
    }

    public String rotate(TwoFactorChallenge challenge) {
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(randomBytes(32));
        challenge.setTokenHash(HashUtils.sha256(token));
        return token;
    }

    public TwoFactorChallenge require(UUID id, UUID sessionId, String token, boolean verified) {
        if (token == null || token.length() != 43) throw TwoFactorException.expired();
        var challenge = challenges.findByTokenHashAndUserIdAndExpiresAtAfter(HashUtils.sha256(token), id, Instant.now())
                .orElseThrow(TwoFactorException::expired);
        if (!Objects.equals(sessionId, challenge.getSessionId()) || challenge.isVerified() != verified
                || (!verified && challenge.getAttempts() >= 5)) throw TwoFactorException.expired();
        return challenge;
    }

    // Callers commit failed attempts even when verification throws.
    public void attempt(TwoFactorChallenge challenge, Runnable verification) {
        challenge.setAttempts(challenge.getAttempts() + 1);
        try {
            verification.run();
        } catch (TwoFactorException ex) {
            if (challenge.getAttempts() >= 5) throw TwoFactorException.expired();
            throw ex;
        }
    }
}
