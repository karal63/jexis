package com.jexis.jexis_backend.subscription.application.useCases;

import com.jexis.jexis_backend.plan.domain.entities.Plan;
import com.jexis.jexis_backend.subscription.domain.entities.Subscription;
import com.jexis.jexis_backend.subscription.domain.enums.SubscriptionStatus;
import com.jexis.jexis_backend.subscription.infrastructure.SubscriptionRepository;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

class GetAccountBillingSubscriptionUseCaseTest {
    private final SubscriptionRepository subscriptions = mock(SubscriptionRepository.class);
    private final GetActiveAccountSubscriptionUseCase activeSubscription = mock(GetActiveAccountSubscriptionUseCase.class);
    private final GetAccountBillingSubscriptionUseCase billing =
            new GetAccountBillingSubscriptionUseCase(subscriptions, activeSubscription);
    private final UUID accountId = UUID.randomUUID();

    @Test
    void showsTheStripeConfirmedPlanWhenItsPeriodStartsAheadOfTheAppClock() {
        var paid = new Subscription();
        var proPlus = new Plan();
        proPlus.setName("PRO+");
        paid.setPlan(proPlus);
        paid.setStatus(SubscriptionStatus.ACTIVE);
        paid.setCurrentPeriodStart(LocalDateTime.now(ZoneOffset.UTC).plusMonths(2));
        when(subscriptions.findNonTerminalPaidSubscriptions(accountId)).thenReturn(List.of(paid));

        assertThat(billing.getCurrentPlanName(accountId, billing.execute(accountId).orElseThrow())).isEqualTo("PRO+");
        verifyNoInteractions(activeSubscription);
    }

    @Test
    void showsTheExistingPlanWhileTheFirstPaidCheckoutIsIncomplete() {
        var pending = new Subscription();
        pending.setStatus(SubscriptionStatus.INCOMPLETE);
        var current = new Subscription();
        var free = new Plan();
        free.setName("Free");
        current.setPlan(free);
        current.setStatus(SubscriptionStatus.ACTIVE);
        when(subscriptions.findNonTerminalPaidSubscriptions(accountId)).thenReturn(List.of(pending));
        when(activeSubscription.execute(accountId)).thenReturn(current);

        var billingSubscription = billing.execute(accountId);
        assertThat(billingSubscription).contains(pending);
        assertThat(billing.getCurrentPlanName(accountId, billingSubscription.orElseThrow())).isEqualTo("Free");
    }
}
