package com.jexis.jexis_backend.audit.application;

import com.jexis.jexis_backend.audit.domain.AuditLog.Change;
import com.jexis.jexis_backend.plan.domain.entities.Plan;
import com.jexis.jexis_backend.plan.domain.entities.Price;
import com.jexis.jexis_backend.plan.application.useCases.GetPlanUseCase;
import com.jexis.jexis_backend.subscription.domain.entities.PendingSubscriptionOperation;
import com.jexis.jexis_backend.subscription.domain.entities.Subscription;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import static com.jexis.jexis_backend.audit.domain.AuditAction.*;
import static com.jexis.jexis_backend.audit.domain.AuditLog.ResourceType.SUBSCRIPTION;

@Service
@RequiredArgsConstructor
public class SubscriptionAudit {
    private final RecordAuditLogUseCase writer;
    private final GetPlanUseCase plans;

    public void requested(PendingSubscriptionOperation op) {
        var plan = plans.execute(op.getPlanId());
        writer.user(op.getAccountId(), SUBSCRIPTION_REQUESTED, SUBSCRIPTION, op.getId(), plan.getName(),
                Map.of("requestedPlan", new Change(null, plan.getName())), Map.of());
    }

    public void planRequested(Subscription s, Plan plan, Price price) {
        writer.user(s.getAccount().getId(), SUBSCRIPTION_REQUESTED, SUBSCRIPTION, s.getId(), s.getPlan().getName(),
                Map.of("requestedPlan", new Change(s.getPlan().getName(), plan.getName()),
                        "requestedPrice", new Change(s.getPrice().getId().toString(), price.getId().toString())), Map.of());
    }

    public record State(String plan, String price, String status, String scheduledPlan, String cancellation,
                        String paymentMethod) {
        public static final State EMPTY = new State(null, null, null, null, null, null);
    }

    public State snapshot(Subscription s) {
        if (s.getId() == null) return State.EMPTY;
        return new State(s.getPlan().getName(), s.getPrice().getId().toString(), s.getStatus().name(),
                s.getScheduledPlan() == null ? null : s.getScheduledPlan().getName(),
                s.isCancelAtPeriodEnd() ? "SCHEDULED" : null, s.getStripePaymentMethodId());
    }

    public void paymentMethod(Subscription s, String next) {
        if (!Objects.equals(s.getStripePaymentMethodId(), next)) {
            writer.user(s.getAccount().getId(), SUBSCRIPTION_CHANGED, SUBSCRIPTION, s.getId(), s.getPlan().getName(),
                    Map.of("paymentMethod", new Change(null, "UPDATED")), Map.of());
        }
    }

    public void changed(Subscription s, State before, boolean stripe) {
        var after = snapshot(s);
        var changes = new LinkedHashMap<String, Change>();
        field(changes, "status", before.status(), after.status());
        field(changes, "plan", before.plan(), after.plan());
        field(changes, "priceId", before.price(), after.price());
        field(changes, "scheduledPlan", before.scheduledPlan(), after.scheduledPlan());
        field(changes, "cancellation", before.cancellation(), after.cancellation());
        if (!Objects.equals(before.paymentMethod(), after.paymentMethod())) {
            changes.put("paymentMethod", new Change(null, "UPDATED"));
        }
        if (changes.isEmpty()) return;
        var accountId = s.getAccount().getId();
        if (stripe) writer.stripe(accountId, SUBSCRIPTION_CHANGED, SUBSCRIPTION, s.getId(), after.plan(), changes, Map.of());
        else writer.user(accountId, SUBSCRIPTION_CHANGED, SUBSCRIPTION, s.getId(), after.plan(), changes, Map.of());
    }

    private void field(Map<String, Change> changes, String key, String old, String next) {
        if (!Objects.equals(old, next)) changes.put(key, new Change(old, next));
    }
}
