package com.jexis.jexis_backend.subscription.domain.exceptions;

import com.jexis.jexis_backend.common.web.error.DomainException;

public class SubscriptionPaymentMethodNotEligibleException extends DomainException {
    public SubscriptionPaymentMethodNotEligibleException() {
        super(422, "SUBSCRIPTION_PAYMENT_METHOD_NOT_ELIGIBLE", "This payment method is unavailable for this subscription");
    }
}
