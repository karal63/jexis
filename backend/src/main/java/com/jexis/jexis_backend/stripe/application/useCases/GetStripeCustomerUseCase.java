package com.jexis.jexis_backend.stripe.application.useCases;

import com.stripe.StripeClient;
import com.stripe.exception.StripeException;
import com.stripe.model.Customer;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class GetStripeCustomerUseCase {
    private final StripeClient client;

    public Customer execute(String customerId) {
        try {
            return client.v1().customers().retrieve(customerId);
        } catch (StripeException e) {
            throw new IllegalStateException("Failed to retrieve Stripe customer", e);
        }
    }
}
