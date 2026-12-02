package com.jexis.jexis_backend.member.domain.exceptions;

import com.jexis.jexis_backend.common.web.error.DomainException;
import org.springframework.http.HttpStatus;

public class ProtectedAccountOwnerException extends DomainException {
    public ProtectedAccountOwnerException() {
        super(HttpStatus.CONFLICT.value(), "PROTECTED_ACCOUNT_OWNER", "The account owner cannot be removed or reassigned");
    }
}
