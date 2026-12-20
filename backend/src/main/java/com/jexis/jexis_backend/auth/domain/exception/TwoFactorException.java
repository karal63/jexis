package com.jexis.jexis_backend.auth.domain.exception;

import com.jexis.jexis_backend.common.web.error.DomainException;

public class TwoFactorException extends DomainException {
    public TwoFactorException(String code) {
        super(400, code, "Two-factor verification failed");
    }

    public static TwoFactorException expired() {
        return new TwoFactorException("MFA_EXPIRED");
    }

    public static TwoFactorException invalid() {
        return new TwoFactorException("MFA_INVALID");
    }
}
