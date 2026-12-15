package com.jexis.jexis_backend.subscription.application.security;

import com.jexis.jexis_backend.account.application.security.AccountAuthorization;
import com.jexis.jexis_backend.subscription.application.useCases.GetSubscriptionUseCase;
import com.jexis.jexis_backend.subscription.domain.entities.Subscription;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Component
@RequiredArgsConstructor
public class SubscriptionAuthorization {
    private final AccountAuthorization accountAuthorization;
    private final GetSubscriptionUseCase getSubscriptionUseCase;

    public boolean isOwner(UUID userId, UUID subscriptionId) {
        Subscription subscription = getSubscriptionUseCase.execute(subscriptionId);
        return accountAuthorization.isOwner(userId, subscription.getAccount().getId());
    }
}
