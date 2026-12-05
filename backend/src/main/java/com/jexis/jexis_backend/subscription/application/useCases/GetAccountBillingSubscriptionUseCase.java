package com.jexis.jexis_backend.subscription.application.useCases;

import com.jexis.jexis_backend.subscription.domain.entities.Subscription;
import com.jexis.jexis_backend.subscription.domain.enums.SubscriptionStatus;
import com.jexis.jexis_backend.subscription.infrastructure.SubscriptionRepository;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class GetAccountBillingSubscriptionUseCase {
    private final SubscriptionRepository subscriptionRepository;
    private final GetActiveAccountSubscriptionUseCase getActiveAccountSubscriptionUseCase;

    @Transactional(readOnly = true)
    public Optional<Subscription> execute(UUID accountId) {
        return subscriptionRepository.findNonTerminalPaidSubscriptions(accountId).stream()
                .findFirst()
                .or(() -> Optional.ofNullable(getActiveAccountSubscriptionUseCase.execute(accountId)));
    }

    @Transactional(readOnly = true)
    public String getCurrentPlanName(UUID accountId, Subscription billingSubscription) {
        var current = billingSubscription.getStatus() == SubscriptionStatus.INCOMPLETE
                ? getActiveAccountSubscriptionUseCase.execute(accountId)
                : billingSubscription;
        return current == null ? null : current.getPlan().getName();
    }
}
