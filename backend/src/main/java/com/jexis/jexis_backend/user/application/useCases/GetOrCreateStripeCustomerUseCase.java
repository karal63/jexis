package com.jexis.jexis_backend.user.application.useCases;

import com.jexis.jexis_backend.stripe.application.useCases.CreateStripeCustomerUseCase;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class GetOrCreateStripeCustomerUseCase {
    private final GetUserUseCase getUserUseCase;
    private final CreateStripeCustomerUseCase createStripeCustomerUseCase;

    @Transactional
    public String execute(UUID userId) {
        var user = getUserUseCase.lockForBilling(userId);
        if (user.getStripeCustomerId() == null) {
            var customer = createStripeCustomerUseCase.execute(user, "billing-customer-" + userId);
            user.setStripeCustomerId(customer.getId());
        }
        return user.getStripeCustomerId();
    }
}
