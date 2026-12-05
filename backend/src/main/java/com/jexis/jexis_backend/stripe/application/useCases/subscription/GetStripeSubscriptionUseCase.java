package com.jexis.jexis_backend.stripe.application.useCases.subscription;

import com.stripe.StripeClient;
import com.stripe.exception.StripeException;
import com.stripe.model.Subscription;
import com.stripe.param.SubscriptionRetrieveParams;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class GetStripeSubscriptionUseCase {
    private final StripeClient client;

    public Subscription execute(String stripeId) {
        try {
            return client.v1().subscriptions().retrieve(stripeId);
        } catch (StripeException e) {
            throw new RuntimeException("Failed to retrieve subscription from Stripe", e);
        }
    }

    public Subscription withPaymentMethod(String stripeId) {
        var params = SubscriptionRetrieveParams.builder()
                .addExpand("default_payment_method")
                .addExpand("customer.invoice_settings.default_payment_method")
                .build();
        try {
            return client.v1().subscriptions().retrieve(stripeId, params);
        } catch (StripeException e) {
            throw new IllegalStateException("Failed to retrieve Stripe subscription billing details", e);
        }
    }
}
