package com.jexis.jexis_backend.user.application.useCases;

import com.jexis.jexis_backend.stripe.application.useCases.GetStripePaymentMethodsUseCase;
import com.stripe.model.PaymentMethod;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class GetPaymentMethodsUseCase {
    private final GetUserUseCase getUserUseCase;
    private final GetStripePaymentMethodsUseCase getStripePaymentMethodsUseCase;

    public List<PaymentMethod> execute(UUID userId) {
        String customerId = getUserUseCase.execute(userId).getStripeCustomerId();
        if (customerId == null) {
            return List.of();
        }
        return getStripePaymentMethodsUseCase.execute(customerId);
    }
}
