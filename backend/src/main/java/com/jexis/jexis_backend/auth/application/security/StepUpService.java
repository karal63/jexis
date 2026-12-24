package com.jexis.jexis_backend.auth.application.security;

import com.jexis.jexis_backend.auth.application.dto.AuthUser;
import com.jexis.jexis_backend.auth.domain.exception.TwoFactorException;
import com.jexis.jexis_backend.auth.infrastructure.TwoFactorChallengeRepository;
import com.jexis.jexis_backend.common.hashUtils.HashUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class StepUpService {
    public enum Purpose {
        ADMIN_ACTION(true), CREATE_USER(true), CHANGE_PASSWORD(true), DELETE_ACCOUNT(true), REVEAL_CARD(false), CHANGE_LIMITS(false),
        MANAGE_BANK(false), CHANGE_PAYOUT_BANK(false), WITHDRAW(false);

        public final boolean passwordRequired;
        Purpose(boolean passwordRequired) { this.passwordRequired = passwordRequired; }
    }

    public record Prompt(String code, String challengeId, Purpose purpose, boolean passwordRequired) {}
    public record Grant(String proof) {}

    private final TwoFactorService mfa;
    private final TwoFactorChallengeRepository challenges;

    // Commit consumption before the controller calls an external provider. Never retry a spent grant.
    @Transactional
    public Prompt authorize(AuthUser user, Purpose purpose, String operation, String proof) {
        mfa.lockSession(user);
        if (!mfa.enabled(user.id())) {
            if (purpose == Purpose.ADMIN_ACTION || proof != null) throw TwoFactorException.expired();
            return null;
        }
        if (proof == null) {
            String token = mfa.issue(user.id(), user.sessionId(), purpose.name(), operation, null);
            return new Prompt("STEP_UP_REQUIRED", token, purpose, purpose.passwordRequired);
        }
        if (proof.length() != 87 || proof.charAt(43) != '.') throw TwoFactorException.expired();
        var challenge = mfa.require(user.id(), user.sessionId(), proof.substring(44), true);
        if (!purpose.name().equals(challenge.getPurpose())
                || !HashUtils.sha256(proof.substring(0, 43) + operation).equals(challenge.getOperationHash()))
            throw TwoFactorException.expired();
        challenges.delete(challenge);
        return null;
    }

    @Transactional(noRollbackFor = TwoFactorException.class)
    public Grant verify(AuthUser user, String token, String password, String code) {
        mfa.throttle(user.id());
        var session = mfa.lockSession(user);
        var challenge = mfa.require(user.id(), user.sessionId(), token, false);
        if (challenge.getOperationHash() == null) throw TwoFactorException.expired();
        var purpose = Purpose.valueOf(challenge.getPurpose());
        mfa.attempt(challenge, () -> {
            if (purpose.passwordRequired) mfa.password(session.getUser(), password);
            mfa.verify(user.id(), code);
        });
        challenge.setVerified(true);
        return new Grant(token + "." + mfa.rotate(challenge));
    }
}
