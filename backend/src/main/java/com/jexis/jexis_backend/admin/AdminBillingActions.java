package com.jexis.jexis_backend.admin;

import com.jexis.jexis_backend.account.application.useCases.CheckAccountResourceLimitUseCase;
import com.jexis.jexis_backend.account.application.useCases.LockAccountUseCase;
import com.jexis.jexis_backend.audit.application.SubscriptionAudit;
import com.jexis.jexis_backend.auth.application.security.StepUpService.Purpose;
import com.jexis.jexis_backend.auth.infrastructure.security.RequireStepUp;
import com.jexis.jexis_backend.invoice.domain.enums.InvoiceStatus;
import com.jexis.jexis_backend.invoice.infrastructure.InvoiceRepository;
import com.jexis.jexis_backend.plan.application.useCases.GetPublicPlansUseCase;
import com.jexis.jexis_backend.plan.domain.entities.Price;
import com.jexis.jexis_backend.stripe.application.useCases.subscription.GetStripeSubscriptionUseCase;
import com.jexis.jexis_backend.subscription.application.useCases.HandleExistingSubscriptionUseCase;
import com.jexis.jexis_backend.subscription.domain.entities.Subscription;
import com.jexis.jexis_backend.subscription.domain.enums.SubscriptionChangeType;
import com.jexis.jexis_backend.subscription.domain.enums.SubscriptionStatus;
import com.jexis.jexis_backend.subscription.domain.exceptions.PlansNotComparableException;
import com.jexis.jexis_backend.subscription.infrastructure.SubscriptionRepository;
import com.stripe.StripeClient;
import com.stripe.exception.StripeException;
import com.stripe.net.RequestOptions;
import com.stripe.param.InvoicePayParams;
import com.stripe.param.SubscriptionUpdateParams;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.*;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/admin/accounts/{accountId}")
@RequiredArgsConstructor
@Transactional(rollbackFor = StripeException.class)
public class AdminBillingActions {
    private final LockAccountUseCase accounts;
    private final SubscriptionRepository subscriptions;
    private final InvoiceRepository invoices;
    private final CheckAccountResourceLimitUseCase limits;
    private final GetPublicPlansUseCase catalog;
    private final HandleExistingSubscriptionUseCase change;
    private final GetStripeSubscriptionUseCase remote;
    private final StripeClient stripe;
    private final SubscriptionAudit audit;

    public record Option(UUID planId, String plan, UUID priceId, long amount, String currency,
                         String cadence, int intervalCount) {}

    private List<Price> options(Subscription sub) {
        return catalog.execute().stream().flatMap(plan -> plan.getCheckoutPrices().stream()).filter(price -> {
            try {
                return sub.determineChange(price) != SubscriptionChangeType.UPGRADE;
            } catch (PlansNotComparableException ignored) {
                return false;
            }
        }).toList();
    }

    @GetMapping("/subscriptions/{id}/options")
    @PreAuthorize("@adminAuthorization.has('SUBSCRIPTIONS_WRITE')")
    @Transactional(readOnly = true)
    public List<Option> options(@PathVariable UUID accountId, @PathVariable UUID id) {
        var sub = subscriptions.findById(id).orElseThrow(BillingConflict::new);
        if (!accountId.equals(sub.getAccount().getId())) throw new BillingConflict();
        if (sub.getStripeSubscriptionId() == null || !limits.eligibleSubscriptionIds(accountId).equals(List.of(id)))
            throw new BillingConflict();
        return options(sub).stream().map(p -> new Option(p.getPlan().getId(), p.getPlan().getName(), p.getId(),
                p.getUnitAmount(), p.getCurrency(), p.getInterval(), p.getIntervalCount())).toList();
    }

    public enum Operation { SCHEDULE, RELEASE, CANCEL, RENEW }
    public record Request(@NotNull Operation operation, @NotNull LocalDateTime periodEnd,
                          @NotNull UUID priceId, LocalDateTime updatedAt, String scheduleId, UUID nextPriceId) {}

    @PostMapping("/subscriptions/{id}/schedule")
    @PreAuthorize("@adminAuthorization.has('SUBSCRIPTIONS_WRITE')")
    @RequireStepUp(Purpose.ADMIN_ACTION)
    public void schedule(@PathVariable UUID accountId, @PathVariable UUID id, @Valid @RequestBody Request request,
                         @RequestParam AdminActionController.Reason reason) throws StripeException {
        accounts.execute(accountId);
        var sub = subscriptions.findById(id).orElseThrow(BillingConflict::new);
        if (!accountId.equals(sub.getAccount().getId()) || sub.getStripeSubscriptionId() == null
                || !request.periodEnd().equals(sub.getCurrentPeriodEnd())
                || !request.priceId().equals(sub.getPrice().getId())
                || !Objects.equals(request.updatedAt(), sub.getUpdatedAt())
                || !Objects.equals(request.scheduleId(), sub.getStripeScheduleId())
                || !limits.eligibleSubscriptionIds(accountId).equals(List.of(id))) throw new BillingConflict();

        boolean releasing = request.operation() == Operation.RELEASE;
        boolean renewing = request.operation() == Operation.RENEW;
        if (releasing != (sub.getStripeScheduleId() != null) || renewing != sub.isCancelAtPeriodEnd()
                || (!releasing && sub.getScheduledPlan() != null)) throw new BillingConflict();

        // Never allow a stale preview to trigger an immediate upgrade.
        Price target = request.operation() == Operation.SCHEDULE ? options(sub).stream()
                .filter(p -> p.getId().equals(request.nextPriceId())).findFirst().orElseThrow(BillingConflict::new) : null;
        var live = remote.execute(sub.getStripeSubscriptionId());
        if (!Objects.equals(live.getSchedule(), sub.getStripeScheduleId())
                || !Objects.equals(live.getCancelAtPeriodEnd(), sub.isCancelAtPeriodEnd())
                || !sub.getStatus().name().equalsIgnoreCase(live.getStatus())
                || live.getItems().getData().size() != 1) throw new BillingConflict();
        var item = live.getItems().getData().get(0);
        if (!item.getPrice().getId().equals(sub.getPrice().getStripePriceId())
                || item.getCurrentPeriodEnd() != request.periodEnd().toEpochSecond(ZoneOffset.UTC))
            throw new BillingConflict();

        var before = audit.snapshot(sub);
        switch (request.operation()) {
            case SCHEDULE -> {
                change.execute(sub, target.getPlan(), target);
                return;
            }
            case RELEASE -> {
                stripe.v1().subscriptionSchedules().release(sub.getStripeScheduleId());
                sub.setScheduledPlan(null);
                sub.setStripeScheduleId(null);
            }
            case CANCEL, RENEW -> {
                var params = SubscriptionUpdateParams.builder().setCancelAtPeriodEnd(!renewing).build();
                stripe.v1().subscriptions().update(sub.getStripeSubscriptionId(), params);
                sub.setCancelAtPeriodEnd(!renewing);
            }
        }
        audit.changed(sub, before, false);
    }

    public record Retry(@NotNull UUID subscriptionId, @Positive long remaining, @NotBlank String currency) {}

    @PostMapping("/invoices/{id}/retry")
    @PreAuthorize("@adminAuthorization.has('INVOICES_RETRY')")
    @RequireStepUp(Purpose.ADMIN_ACTION)
    public ResponseEntity<Void> retry(@PathVariable UUID accountId, @PathVariable UUID id,
            @Valid @RequestBody Retry retry, @RequestParam AdminActionController.Reason reason) throws StripeException {
        accounts.execute(accountId);
        var paid = subscriptions.findNonTerminalPaidSubscriptions(accountId);
        if (paid.size() != 1 || !paid.get(0).getId().equals(retry.subscriptionId())
                || !EnumSet.of(SubscriptionStatus.PAST_DUE, SubscriptionStatus.UNPAID, SubscriptionStatus.INCOMPLETE)
                        .contains(paid.get(0).getStatus())) throw new BillingConflict();
        var invoice = invoices.findFirstBySubscriptionIdAndStatusOrderByCreatedAtDescIdDesc(
                retry.subscriptionId(), InvoiceStatus.OPEN).orElseThrow(BillingConflict::new);
        if (!id.equals(invoice.getId()) || !Objects.equals(invoice.getAmountRemaining(), retry.remaining())
                || !invoice.getCurrency().equalsIgnoreCase(retry.currency())) throw new BillingConflict();

        var billing = remote.execute(paid.get(0).getStripeSubscriptionId());
        if (!invoice.getStripeInvoiceId().equals(billing.getLatestInvoice())
                || !paid.get(0).getStatus().name().equalsIgnoreCase(billing.getStatus())) throw new BillingConflict();
        var service = stripe.v1().invoices();
        var live = service.retrieve(invoice.getStripeInvoiceId());
        if (!"open".equals(live.getStatus()) || !Objects.equals(live.getAmountRemaining(), retry.remaining())
                || !retry.currency().equalsIgnoreCase(live.getCurrency()) || live.getParent() == null
                || live.getParent().getSubscriptionDetails() == null || !paid.get(0).getStripeSubscriptionId()
                        .equals(live.getParent().getSubscriptionDetails().getSubscription())) throw new BillingConflict();
        var options = RequestOptions.builder().setIdempotencyKey("admin-retry-" + id + "-" + live.getAttemptCount()).build();
        service.pay(invoice.getStripeInvoiceId(), InvoicePayParams.builder().build(), options);
        // Only a signed invoice webhook confirms payment locally.
        return ResponseEntity.accepted().build();
    }
}
