package com.jexis.jexis_backend.dispute.domain.exceptions;

import com.jexis.jexis_backend.common.web.error.DomainException;

public class DisputeRequestException extends DomainException {
    public DisputeRequestException(int status, String code, String message) {
        super(status, code, message);
    }
}
