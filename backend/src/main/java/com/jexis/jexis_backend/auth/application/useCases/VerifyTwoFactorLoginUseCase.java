package com.jexis.jexis_backend.auth.application.useCases;

import com.jexis.jexis_backend.auth.application.dto.LoginResult;
import com.jexis.jexis_backend.auth.application.security.*;
import com.jexis.jexis_backend.auth.domain.exception.TwoFactorException;
import com.jexis.jexis_backend.auth.infrastructure.*;
import com.jexis.jexis_backend.common.dtoHelpers.DtoHelper;
import com.jexis.jexis_backend.common.hashUtils.HashUtils;
import com.jexis.jexis_backend.emailService.application.EmailMessages;
import com.jexis.jexis_backend.emailService.infrastructure.messaging.EmailProducer;
import com.jexis.jexis_backend.emailService.infrastructure.messaging.EmailTask;
import java.time.Instant;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class VerifyTwoFactorLoginUseCase {
    private final TwoFactorService mfa;
    private final TwoFactorChallengeRepository challenges;
    private final RecoveryCodeRepository recovery;
    private final AuthSessionService sessions;
    private final DtoHelper dto;
    private final EmailProducer emails;

    @Transactional(noRollbackFor = TwoFactorException.class)
    public LoginResult execute(String token, String method, String code, String userAgent) {
        if (token == null || token.length() != 43) throw TwoFactorException.expired();
        UUID id = challenges.owner(HashUtils.sha256(token)).orElseThrow(TwoFactorException::expired);
        mfa.throttle(id);
        var user = mfa.lock(id);
        var challenge = mfa.require(id, null, token, false);
        if (!"LOGIN".equals(challenge.getPurpose()) || !mfa.enabled(id)) throw TwoFactorException.expired();
        boolean recovered = "RECOVERY_CODE".equals(method);
        mfa.attempt(challenge, () -> {
            if ("TOTP".equals(method)) {
                mfa.verify(id, code);
            } else if (recovered && code != null && code.length() <= 32) {
                String raw = code.replace("-", "").strip().toUpperCase(Locale.ROOT);
                if (recovery.redeem(id, HashUtils.sha256(raw), Instant.now()) != 1) throw TwoFactorException.invalid();
            } else {
                throw TwoFactorException.invalid();
            }
        });
        challenges.delete(challenge);
        if (recovered) {
            emails.sendEmailTask(new EmailTask(user.getEmail(), EmailMessages.recoverySubject(),
                    EmailMessages.recoveryBody()));
        }
        return new LoginResult(dto.toUserDto(user), sessions.create(id, userAgent, AuthSessionService.LoginMethod.valueOf(method)));
    }
}
