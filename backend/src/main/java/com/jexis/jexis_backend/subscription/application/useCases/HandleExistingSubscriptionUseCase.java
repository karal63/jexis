package com.jexis.jexis_backend.subscription.application.useCases;

import com.jexis.jexis_backend.audit.application.SubscriptionAudit;
import org.springframework.transaction.annotation.Transactional;

import com.jexis.jexis_backend.plan.domain.entities.Plan;
import com.jexis.jexis_backend.plan.domain.entities.Price;
import com.jexis.jexis_backend.stripe.application.useCases.subscription.ScheduleStripeSubscriptionDowngradeUseCase;
import com.jexis.jexis_backend.stripe.application.useCases.subscription.UpgradeStripeSubscriptionUseCase;
import com.jexis.jexis_backend.subscription.domain.entities.Subscription;
import com.jexis.jexis_backend.subscription.domain.enums.SubscriptionChangeType;
import com.jexis.jexis_backend.subscription.domain.exceptions.SubscriptionExistsForAccountException;
import com.jexis.jexis_backend.subscription.infrastructure.SubscriptionRepository;
import com.stripe.model.SubscriptionSchedule;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@Transactional
@RequiredArgsConstructor
public class HandleExistingSubscriptionUseCase {
    private final SubscriptionAudit audit;
    private final UpgradeStripeSubscriptionUseCase upgradeStripeSubscriptionUseCase;
    private final ScheduleStripeSubscriptionDowngradeUseCase scheduleStripeSubscriptionDowngradeUseCase;
    private final SubscriptionRepository subscriptionRepository;

    public void execute(Subscription activeSubscription, Plan plan) {
        if (activeSubscription.getPlan().getId().equals(plan.getId())) {
            throw new SubscriptionExistsForAccountException();
        }
        execute(activeSubscription, plan, plan.getDefaultPrice());
    }

    public void execute(Subscription activeSubscription, Plan plan, Price price) {
        if (price.getId().equals(activeSubscription.getPrice().getId())) {
            throw new SubscriptionExistsForAccountException();
        }

        var before = audit.snapshot(activeSubscription);
        SubscriptionChangeType changeType = activeSubscription.determineChange(price);

        if (changeType != SubscriptionChangeType.UPGRADE) {
            SubscriptionSchedule schedule = scheduleStripeSubscriptionDowngradeUseCase.execute(
                    activeSubscription.getStripeSubscriptionId(),
                    price.getStripePriceId()
            );
            activeSubscription.setScheduledPlan(plan);
            if (schedule != null) {
                activeSubscription.setStripeScheduleId(schedule.getId());
            }
        } else {
            upgradeStripeSubscriptionUseCase.execute(
                    activeSubscription.getStripeSubscriptionId(),
                    price.getStripePriceId()
            );
            activeSubscription.setScheduledPlan(null);
            activeSubscription.setStripeScheduleId(null);
        }
        subscriptionRepository.save(activeSubscription);
        audit.planRequested(activeSubscription, plan, price);
        audit.changed(activeSubscription, before, false);
    }
}
