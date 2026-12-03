package com.jexis.jexis_backend.user.application.useCases;

import com.jexis.jexis_backend.stripe.application.useCases.CreateStripeCustomerPortalSessionUseCase;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.UUID;

@Service
@RequiredArgsConstructor
public class CreatePaymentMethodSetupUseCase {
    private final GetOrCreateStripeCustomerUseCase getOrCreateStripeCustomerUseCase;
    private final CreateStripeCustomerPortalSessionUseCase createStripeCustomerPortalSessionUseCase;

    public String execute(UUID userId) {
        return createStripeCustomerPortalSessionUseCase.execute(getOrCreateStripeCustomerUseCase.execute(userId));
    }
}
