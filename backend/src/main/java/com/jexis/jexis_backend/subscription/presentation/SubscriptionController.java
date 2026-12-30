package com.jexis.jexis_backend.subscription.presentation;

import com.jexis.jexis_backend.admin.AdminActionController.Reason;
import com.jexis.jexis_backend.auth.application.security.StepUpService.Purpose;
import com.jexis.jexis_backend.auth.infrastructure.security.RequireStepUp;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.jexis.jexis_backend.auth.application.dto.AuthUser;
import com.jexis.jexis_backend.common.dtoHelpers.DtoHelper;
import com.jexis.jexis_backend.invoice.application.useCases.GetSubscriptionInvoicesUseCase;
import com.jexis.jexis_backend.plan.application.useCases.GetPublicPlansUseCase;
import com.jexis.jexis_backend.subscription.application.dto.AccountSubscriptionPlanResponseDto;
import com.jexis.jexis_backend.subscription.application.dto.SetSubscriptionPaymentMethodDto;
import com.jexis.jexis_backend.subscription.application.dto.SubscriptionAdminResponseDto;
import com.jexis.jexis_backend.subscription.application.dto.SubscriptionPageAdminResponseDto;
import com.jexis.jexis_backend.subscription.application.dto.SubscriptionPageResponseDto;
import com.jexis.jexis_backend.subscription.application.dto.SubscriptionResponseDto;
import com.jexis.jexis_backend.subscription.application.dto.EffectiveSubscriptionEntitlementDto;
import com.jexis.jexis_backend.subscription.application.dto.CreateCheckoutDto;
import com.jexis.jexis_backend.subscription.application.dto.CreateCheckoutResult;
import com.jexis.jexis_backend.subscription.application.dto.CreateSubscriptionDto;
import com.jexis.jexis_backend.subscription.application.dto.SaveSubscriptionEntitlementDto;
import com.jexis.jexis_backend.subscription.application.useCases.*;
import com.jexis.jexis_backend.subscription.domain.entities.Subscription;
import com.jexis.jexis_backend.subscription.domain.enums.SubscriptionChangeType;
import com.jexis.jexis_backend.subscription.domain.enums.SubscriptionStatus;
import com.jexis.jexis_backend.subscription.domain.exceptions.PlansNotComparableException;
import com.jexis.jexis_backend.subscription.domain.entities.SubscriptionEntitlement;
import com.jexis.jexis_backend.user.application.dto.PaymentMethodResponseDto;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.data.domain.Page;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.ResponseEntity;


import lombok.RequiredArgsConstructor;

@RestController
@RequiredArgsConstructor
public class SubscriptionController {
    private final GetAllSubscriptionsUseCase getAllSubscriptionsUseCase;
    private final CreateCheckoutUseCase createCheckoutUseCase;
    private final GetSubscriptionUseCase getSubscriptionUseCase;
    private final CreateSubscriptionUseCase createSubscriptionUseCase;
    private final SetSubscriptionPaymentMethodUseCase setSubscriptionPaymentMethodUseCase;
    private final ScheduleSubscriptionCancellationUseCase scheduleSubscriptionCancellationUseCase;
    private final CancelScheduledDowngradeUseCase cancelScheduledDowngradeUseCase;
    private final GetSubscriptionEntitlementsUseCase getSubscriptionEntitlementsUseCase;
    private final GetEffectiveSubscriptionEntitlementsUseCase getEffectiveSubscriptionEntitlementsUseCase;
    private final SaveSubscriptionEntitlementsUseCase saveSubscriptionEntitlementsUseCase;
    private final DtoHelper dtoHelper;
    private final GetMySubscriptionsUseCase getMySubscriptionsUseCase;
    private final GetAccountBillingSubscriptionUseCase getAccountBillingSubscriptionUseCase;
    private final GetPublicPlansUseCase getPublicPlansUseCase;
    private final GetSubscriptionInvoicesUseCase getSubscriptionInvoicesUseCase;
    private final GetSubscriptionPaymentMethodUseCase getSubscriptionPaymentMethodUseCase;

    @GetMapping("/admin/subscriptions")
    @PreAuthorize("@adminAuthorization.hasPlatform('SUBSCRIPTIONS_READ')")
    public SubscriptionPageAdminResponseDto list(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int pageSize) {
        return mapToPageAdminResponse(getAllSubscriptionsUseCase.execute(page, pageSize));
    }

    @GetMapping("/admin/subscriptions/{id}/entitlements")
    @PreAuthorize("@adminAuthorization.has('ENTITLEMENTS_READ')")
    public List<SubscriptionEntitlement> listEntitlements(@PathVariable UUID id) {
        return getSubscriptionEntitlementsUseCase.execute(id);
    }

    @PostMapping("/admin/subscriptions/{id}/entitlements")
    @PreAuthorize("@adminAuthorization.has('ENTITLEMENTS_WRITE')")
    @RequireStepUp(Purpose.ADMIN_ACTION)
    public List<SubscriptionEntitlement> saveEntitlements(@PathVariable UUID id, @Valid @RequestBody List<SaveSubscriptionEntitlementDto> dtos,
            @RequestParam(required = false) Reason reason) {
        return saveSubscriptionEntitlementsUseCase.execute(id, dtos);
    }

    @GetMapping("/subscriptions/{id}")
    @PreAuthorize("@subscriptionAuthorization.isOwner(authentication.principal.id(), #id)")
    public SubscriptionResponseDto get(@PathVariable UUID id) {
        return dtoHelper.toSubscriptionDtoWithOptionalPaymentMethod(getSubscriptionUseCase.execute(id));
    }

    @GetMapping("/subscriptions/{id}/entitlements")
    @PreAuthorize("@subscriptionAuthorization.isOwner(authentication.principal.id(), #id)")
    public List<EffectiveSubscriptionEntitlementDto> listEffectiveEntitlements(@PathVariable UUID id) {
        return getEffectiveSubscriptionEntitlementsUseCase.execute(id);
    }

    @PostMapping("/subscriptions/checkout")
    @PreAuthorize("@accountAuthorization.isOwner(authentication.principal.id(), #dto.accountId)")
    public ResponseEntity<String> createCheckoutSession(@Valid @RequestBody CreateCheckoutDto dto, @AuthenticationPrincipal AuthUser user) {
        CreateCheckoutResult result = createCheckoutUseCase.execute(dto, user.id());
        if (result.directSubscriptionChange()) {
            return ResponseEntity.noContent().build();
        }
        return ResponseEntity.ok(result.checkoutUrl());
    }

    @PostMapping("/subscriptions/create")
    @PreAuthorize("@accountAuthorization.isOwner(authentication.principal.id(), #dto.accountId)")
    public void create(@Valid @RequestBody CreateSubscriptionDto dto, @AuthenticationPrincipal AuthUser user) {
        createSubscriptionUseCase.execute(dto, user.id());
    }

    @GetMapping("/subscriptions/{id}/payment-method")
    @PreAuthorize("@subscriptionAuthorization.isOwner(authentication.principal.id(), #id)")
    public ResponseEntity<PaymentMethodResponseDto> getPaymentMethod(@PathVariable UUID id) {
        var subscription = getSubscriptionUseCase.execute(id);
        var method = getSubscriptionPaymentMethodUseCase.execute(subscription);
        return method == null ? ResponseEntity.noContent().build() : ResponseEntity.ok(method);
    }

    @PostMapping("/subscriptions/{id}/payment-method")
    @PreAuthorize("@subscriptionAuthorization.isOwner(authentication.principal.id(), #id)")
    public void changePaymentMethod(@PathVariable UUID id, @Valid @RequestBody SetSubscriptionPaymentMethodDto dto, @AuthenticationPrincipal AuthUser user) {
        setSubscriptionPaymentMethodUseCase.execute(id, dto, user.id());
    }

    @PostMapping("/subscriptions/{id}/cancel")
    @PreAuthorize("@subscriptionAuthorization.isOwner(authentication.principal.id(), #id)")
    public void cancel(@PathVariable UUID id) {
        scheduleSubscriptionCancellationUseCase.execute(id);
    }

    @PostMapping({"/subscriptions/{id}/cancel-downgrade", "/subscriptions/{id}/cancel-scheduled-downgrade"})
    @PreAuthorize("@subscriptionAuthorization.isOwner(authentication.principal.id(), #id)")
    public void cancelDowngrade(@PathVariable UUID id) {
        cancelScheduledDowngradeUseCase.execute(id);
    }

    /**
     * Get the authenticated user's subscriptions for accounts they own
     *
     * @param user user dto
     * @return subscription list
     */
    @GetMapping("/me/subscriptions")
    public SubscriptionPageResponseDto getMySubscriptions(
            @AuthenticationPrincipal AuthUser user,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int pageSize) {
        return mapToPageResponse(getMySubscriptionsUseCase.execute(user.id(), page, pageSize));
    }

    @GetMapping("/accounts/{accountId}/active-subscription")
    @PreAuthorize("@accountAuthorization.isOwner(authentication.principal.id(), #accountId)")
    public ResponseEntity<AccountSubscriptionPlanResponseDto> getAccountSubscription(
            @PathVariable UUID accountId, @AuthenticationPrincipal AuthUser user) {
        return getAccountBillingSubscriptionUseCase.execute(accountId)
                .map(subscription -> toAccountSubscriptionPlan(accountId, subscription, user))
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.noContent().build());
    }

    private AccountSubscriptionPlanResponseDto toAccountSubscriptionPlan(UUID accountId, Subscription subscription, AuthUser user) {
        var plan = subscription.getPlan();
        var periodEnd = subscription.getCurrentPeriodEnd();
        var currentPrice = subscription.getPrice();
        var changes = getAvailableChanges(subscription);
        boolean canCancel = subscription.getStripeSubscriptionId() != null
                && subscription.getStatus() != SubscriptionStatus.INCOMPLETE
                && !subscription.isCancelAtPeriodEnd();
        UUID payableInvoiceId = subscription.getStripeSubscriptionId() == null ? null : switch (subscription.getStatus()) {
            case INCOMPLETE, PAST_DUE, UNPAID -> getSubscriptionInvoicesUseCase
                    .findLatestOpenInvoiceId(subscription.getId()).orElse(null);
            default -> null;
        };
        boolean hasBillingCustomer = subscription.getStripeSubscriptionId() != null
                && subscription.getUser() != null;
        boolean canChangePaymentMethod = hasBillingCustomer && user != null
                && user.id().equals(subscription.getUser().getId());
        return new AccountSubscriptionPlanResponseDto(
                plan.getId(),
                plan.getName(),
                getAccountBillingSubscriptionUseCase.getCurrentPlanName(accountId, subscription),
                plan.getCode(),
                subscription.getId(),
                subscription.getStatus(),
                periodEnd == null ? null : periodEnd.toInstant(ZoneOffset.UTC),
                subscription.isCancelAtPeriodEnd(),
                canCancel,
                changes.plans(),
                currentPrice == null ? null : currentPrice.getId(),
                currentPrice == null ? null : currentPrice.getInterval(),
                changes.prices(),
                payableInvoiceId,
                canChangePaymentMethod,
                getEffectiveSubscriptionEntitlementsUseCase.catalogLimits(subscription)
        );
    }

    private record AvailableChanges(Map<UUID, SubscriptionChangeType> plans, Map<UUID, SubscriptionChangeType> prices) {}

    private AvailableChanges getAvailableChanges(Subscription subscription) {
        var current = subscription.getPlan();
        var currentPrice = subscription.getPrice();
        if (subscription.getStripeSubscriptionId() == null || current.isFreePlan() || currentPrice == null
                || subscription.getStatus() == SubscriptionStatus.INCOMPLETE) {
            return new AvailableChanges(Map.of(), Map.of());
        }

        Map<UUID, SubscriptionChangeType> plans = new HashMap<>();
        Map<UUID, SubscriptionChangeType> prices = new HashMap<>();
        for (var candidate : getPublicPlansUseCase.execute()) {
            for (var price : candidate.getCheckoutPrices()) {
                if (price.getId().equals(currentPrice.getId())) {
                    continue;
                }
                try {
                    var change = subscription.determineChange(price);
                    prices.put(price.getId(), change);
                    if (!candidate.getId().equals(current.getId()) && candidate.getDefaultPrice() != null
                            && price.getId().equals(candidate.getDefaultPrice().getId())) {
                        plans.put(candidate.getId(), change);
                    }
                } catch (PlansNotComparableException ignored) {
                    // This price has no checkout action for the current subscription.
                }
            }
        }
        return new AvailableChanges(plans, prices);
    }

    private SubscriptionPageResponseDto mapToPageResponse(Page<Subscription> subscriptionsPage) {
        List<SubscriptionResponseDto> items = subscriptionsPage.getContent().stream()
                .map(dtoHelper::toSubscriptionDtoWithOptionalPaymentMethod)
                .toList();
        return new SubscriptionPageResponseDto(
                items,
                subscriptionsPage.getNumber(),
                subscriptionsPage.getSize(),
                subscriptionsPage.getTotalElements(),
                subscriptionsPage.getTotalPages()
        );
    }

    private SubscriptionPageAdminResponseDto mapToPageAdminResponse(Page<Subscription> subscriptionsPage) {
        List<SubscriptionAdminResponseDto> items = subscriptionsPage.getContent().stream()
                .map(dtoHelper::toSubscriptionAdminDto)
                .toList();
        return new SubscriptionPageAdminResponseDto(
                items,
                subscriptionsPage.getNumber() + 1,
                subscriptionsPage.getSize(),
                subscriptionsPage.getTotalElements(),
                subscriptionsPage.getTotalPages()
        );
    }
}
