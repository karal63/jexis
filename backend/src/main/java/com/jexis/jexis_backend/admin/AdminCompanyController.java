package com.jexis.jexis_backend.admin;

import com.jexis.jexis_backend.account.application.useCases.CheckAccountResourceLimitUseCase;
import com.jexis.jexis_backend.audit.domain.AuditAction;
import com.jexis.jexis_backend.audit.domain.AuditLog;
import com.jexis.jexis_backend.audit.infrastructure.AuditLogRepository;
import com.jexis.jexis_backend.invoice.domain.enums.InvoiceStatus;
import com.jexis.jexis_backend.invoice.infrastructure.InvoiceRepository;
import com.jexis.jexis_backend.subscription.domain.enums.SubscriptionStatus;
import com.jexis.jexis_backend.subscription.infrastructure.SubscriptionRepository;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/admin/accounts/{accountId}")
@RequiredArgsConstructor
public class AdminCompanyController {
    private static final Sort NEWEST = Sort.by(Sort.Direction.DESC, "createdAt", "id");
    private final CheckAccountResourceLimitUseCase limits;
    private final SubscriptionRepository subscriptions;
    private final InvoiceRepository invoices;
    private final AuditLogRepository activity;

    @GetMapping("/limits")
    @PreAuthorize("@adminAuthorization.has('COMPANIES_READ')")
    public List<CheckAccountResourceLimitUseCase.ResourceCheck> limits(@PathVariable UUID accountId) {
        return limits.overview(accountId);
    }

    public record Subscription(UUID id, String stripeSubscriptionId, UUID billingUserId, String plan,
            SubscriptionStatus status, boolean eligible, LocalDateTime periodStart, LocalDateTime periodEnd,
            boolean cancelAtPeriodEnd, LocalDateTime canceledAt, String scheduledPlan,
            Long amount, String currency, String interval, Integer intervalCount) {}

    @GetMapping("/subscriptions")
    @PreAuthorize("@adminAuthorization.has('SUBSCRIPTIONS_READ')")
    public AdminPage<Subscription> subscriptions(@PathVariable UUID accountId,
            @RequestParam(required = false) UUID recordId,
            @RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "20") int pageSize) {
        var rows = subscriptions.findForAdmin(accountId, recordId,
                AdminQuery.page(page, pageSize, Sort.by(Sort.Direction.DESC, "currentPeriodStart", "id")));
        // Resolve against all subscriptions, even when viewing a single result or an older page.
        var eligible = limits.eligibleSubscriptionIds(accountId);
        return AdminPage.of(rows.map(s -> new Subscription(s.getId(), s.getStripeSubscriptionId(),
                s.getUser().getId(), s.getPlan().getName(), s.getStatus(), eligible.contains(s.getId()),
                s.getCurrentPeriodStart(),
                s.getCurrentPeriodEnd(), s.isCancelAtPeriodEnd(), s.getCanceledAt(),
                s.getScheduledPlan() == null ? null : s.getScheduledPlan().getName(), s.getPrice().getUnitAmount(),
                s.getPrice().getCurrency(), s.getPrice().getInterval(), s.getPrice().getIntervalCount())));
    }

    public record Invoice(UUID id, UUID subscriptionId, String number, LocalDateTime createdAt,
            Long due, Long paid, Long remaining, String currency, InvoiceStatus status) {}

    @GetMapping("/invoices")
    @PreAuthorize("@adminAuthorization.has('INVOICES_READ')")
    public AdminPage<Invoice> invoices(@PathVariable UUID accountId, @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int pageSize, @RequestParam(required = false) UUID recordId) {
        var rows = invoices.findForAdmin(accountId, recordId, AdminQuery.page(page, pageSize, NEWEST));
        return AdminPage.of(rows.map(i -> new Invoice(i.id(), i.subscriptionId(), i.invoiceNumber(),
                i.createdAt(), i.amountDue(), i.amountPaid(), i.amountRemaining(), i.currency(), i.status())));
    }

    // Names, changes and metadata can contain contact or payment details.
    public record Event(UUID id, Instant createdAt, AuditLog.ActorType actorType, UUID actorId,
            AuditAction action, AuditLog.ResourceType resourceType, UUID resourceId) {}

    @GetMapping("/activity")
    @PreAuthorize("@adminAuthorization.has('COMPANY_HISTORY_READ')")
    public AdminPage<Event> activity(@PathVariable UUID accountId, @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int pageSize) {
        var rows = activity.findByAccountId(accountId, AdminQuery.page(page, pageSize, NEWEST));
        return AdminPage.of(rows.map(e -> new Event(e.getId(), e.getCreatedAt(), e.getActorType(),
                e.getActorId(), e.getAction(), e.getResourceType(), e.getResourceId())));
    }
}
