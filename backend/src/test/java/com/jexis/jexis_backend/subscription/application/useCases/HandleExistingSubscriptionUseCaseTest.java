package com.jexis.jexis_backend.subscription.application.useCases;

import com.jexis.jexis_backend.plan.domain.entities.Plan;
import com.jexis.jexis_backend.plan.domain.entities.Price;
import com.jexis.jexis_backend.stripe.application.useCases.subscription.ScheduleStripeSubscriptionDowngradeUseCase;
import com.jexis.jexis_backend.stripe.application.useCases.subscription.UpgradeStripeSubscriptionUseCase;
import com.jexis.jexis_backend.subscription.domain.entities.Subscription;
import com.jexis.jexis_backend.subscription.infrastructure.SubscriptionRepository;
import java.util.UUID;
import org.junit.jupiter.api.Test;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

class HandleExistingSubscriptionUseCaseTest {
    @Test
    void equalCostBillingIntervalSwitchSchedulesTheSelectedPrice() {
        var upgrade = mock(UpgradeStripeSubscriptionUseCase.class);
        var schedule = mock(ScheduleStripeSubscriptionDowngradeUseCase.class);
        var subscriptions = mock(SubscriptionRepository.class);
        var useCase = new HandleExistingSubscriptionUseCase(mock(com.jexis.jexis_backend.audit.application.SubscriptionAudit.class), upgrade, schedule, subscriptions);
        var plan = new Plan();
        plan.setId(UUID.randomUUID());
        var monthly = new Price(plan, "price_month", "usd", 1000L, "month", 1, true);
        monthly.setId(UUID.randomUUID());
        plan.setDefaultPrice(monthly);
        var yearly = new Price(plan, "price_year", "usd", 12000L, "year", 1, true);
        yearly.setId(UUID.randomUUID());
        var subscription = new Subscription();
        subscription.setPlan(plan);
        subscription.setPrice(monthly);
        subscription.setStripeSubscriptionId("sub_test");

        useCase.execute(subscription, plan, yearly);

        verify(schedule).execute("sub_test", "price_year");
        verify(subscriptions).save(subscription);
        verifyNoInteractions(upgrade);
    }
}
