package com.jexis.jexis_backend.user.domain.exceptions;

import com.jexis.jexis_backend.common.web.error.DomainException;

public class PaymentMethodNotFoundException extends DomainException {
    public PaymentMethodNotFoundException() {
        super(404, "PAYMENT_METHOD_NOT_FOUND", "Payment method not found");
    }
}
