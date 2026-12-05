package com.jexis.jexis_backend.user.domain.exceptions;

import com.jexis.jexis_backend.common.web.error.DomainException;

public class PaymentMethodInUseException extends DomainException {
    public PaymentMethodInUseException() {
        super(409, "PAYMENT_METHOD_IN_USE", "This payment method is still used for billing");
    }
}
