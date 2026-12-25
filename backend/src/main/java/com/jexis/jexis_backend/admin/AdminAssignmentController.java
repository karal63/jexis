package com.jexis.jexis_backend.admin;

import com.jexis.jexis_backend.account.application.useCases.LockAccountUseCase;
import com.jexis.jexis_backend.auth.application.security.StepUpService.Purpose;
import com.jexis.jexis_backend.auth.infrastructure.security.RequireStepUp;
import com.jexis.jexis_backend.plan.application.dto.SavePlanEntitlementDto;
import com.jexis.jexis_backend.plan.application.useCases.SavePlanEntitlementsUseCase;
import com.jexis.jexis_backend.plan.infrastructure.PlanEntitlementRepository;
import com.jexis.jexis_backend.subscription.application.dto.SaveSubscriptionEntitlementDto;
import com.jexis.jexis_backend.subscription.application.useCases.SaveSubscriptionEntitlementsUseCase;
import com.jexis.jexis_backend.subscription.domain.entities.Subscription;
import com.jexis.jexis_backend.subscription.domain.enums.SubscriptionStatus;
import com.jexis.jexis_backend.subscription.infrastructure.SubscriptionEntitlementRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/admin")
@RequiredArgsConstructor
@Transactional
public class AdminAssignmentController {
    private final PlanEntitlementRepository plans;
    private final SubscriptionEntitlementRepository subscriptions;
    private final SavePlanEntitlementsUseCase savePlan;
    private final SaveSubscriptionEntitlementsUseCase saveOverrides;
    private final LockAccountUseCase accounts;
    private final EntityManager em;

    // Omission means unchanged. Only an explicit null removes an assignment.
    public record Edit(@NotNull Map<UUID, String> expected, @NotEmpty Map<UUID, String> changes,
                       UUID planId, Map<UUID, String> inherited) {
        Map<UUID, String> apply(Map<UUID, String> current) {
            if (!current.equals(expected)) throw new BillingConflict();
            var merged = new HashMap<>(current);
            changes.forEach((id, value) -> {
                if (value == null) merged.remove(id);
                else merged.put(id, value);
            });
            return merged;
        }
    }

    private Map<UUID, String> lockedPlan(UUID id) {
        plans.lockParent(id);
        var values = new HashMap<UUID, String>();
        plans.findByPlanId(id).forEach(item -> values.put(item.getEntitlement().getId(), item.getValue()));
        return values;
    }

    @PatchMapping("/plans/{id}/entitlements")
    @PreAuthorize("@adminAuthorization.has('ENTITLEMENTS_WRITE')")
    @RequireStepUp(Purpose.ADMIN_ACTION)
    public void assign(@PathVariable UUID id, @Valid @RequestBody Edit edit,
            @RequestParam AdminActionController.Reason reason) {
        var merged = edit.apply(lockedPlan(id));
        savePlan.execute(id, merged.entrySet().stream()
                .map(e -> new SavePlanEntitlementDto(e.getKey(), e.getValue())).toList());
    }

    @PatchMapping("/accounts/{accountId}/subscriptions/{id}/entitlements")
    @PreAuthorize("@adminAuthorization.has('ENTITLEMENTS_WRITE')")
    @RequireStepUp(Purpose.ADMIN_ACTION)
    public void override(@PathVariable UUID accountId, @PathVariable UUID id, @Valid @RequestBody Edit edit,
            @RequestParam AdminActionController.Reason reason) {
        accounts.execute(accountId);
        var sub = em.find(Subscription.class, id, LockModeType.PESSIMISTIC_WRITE);
        if (sub == null || !sub.getAccount().getId().equals(accountId)
                || sub.getStatus() == SubscriptionStatus.CANCELED || sub.getStatus() == SubscriptionStatus.INCOMPLETE_EXPIRED
                || !sub.getPlan().getId().equals(edit.planId())
                || !lockedPlan(edit.planId()).equals(edit.inherited())) throw new BillingConflict();
        var values = new HashMap<UUID, String>();
        subscriptions.findBySubscriptionId(id).forEach(item -> values.put(item.getEntitlement().getId(), item.getValue()));
        var merged = edit.apply(values);
        saveOverrides.execute(id, merged.entrySet().stream()
                .map(e -> new SaveSubscriptionEntitlementDto(e.getKey(), e.getValue())).toList());
    }
}
