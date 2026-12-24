package com.jexis.jexis_backend.admin;

import com.jexis.jexis_backend.invoice.domain.enums.InvoiceStatus;
import com.jexis.jexis_backend.subscription.domain.enums.SubscriptionStatus;
import java.time.*;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Sort;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/admin/billing")
@RequiredArgsConstructor
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public class AdminBillingController {
    private final JdbcClient db;

    public record Subscription(UUID id, UUID accountId, String company, boolean deleted, UUID billingUserId,
            UUID planId, String plan, UUID priceId, long amount, String currency, String cadence, int intervalCount,
            String stripeSubscriptionId, String status, LocalDateTime createdAt, LocalDateTime periodStart,
            LocalDateTime periodEnd, boolean cancelAtPeriodEnd, LocalDateTime canceledAt,
            String scheduledPlan, String stripeScheduleId, LocalDateTime updatedAt) {}

    @GetMapping("/subscriptions")
    @PreAuthorize("@adminAuthorization.has('SUBSCRIPTIONS_READ')")
    public AdminPage<Subscription> subscriptions(@RequestParam(required = false) UUID accountId,
            @RequestParam(required = false) UUID recordId, @RequestParam(required = false) UUID planId,
            @RequestParam(required = false) SubscriptionStatus status,
            @RequestParam(required = false) LocalDate from, @RequestParam(required = false) LocalDate to,
            @RequestHeader(value = "X-Jexis-Search", required = false) String encoded,
            @RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "20") int pageSize,
            @RequestParam(defaultValue = "desc") String sortDirection) {
        var query = new Directory("""
                SELECT s.id, s.account_id, concat_ws(' ', a.first_name, a.last_name) AS company,
                       a.is_deleted AS deleted, s.user_id AS billing_user_id, s.plan_id, p.name AS plan,
                       s.price_id, r.unit_amount AS amount, r.currency, r.interval AS cadence, r.interval_count,
                       s.stripe_subscription_id, s.status, s.created_at, s.current_period_start AS period_start,
                       s.current_period_end AS period_end, s.cancel_at_period_end, s.canceled_at,
                       n.name AS scheduled_plan, s.stripe_schedule_id, s.updated_at
                FROM subscriptions s JOIN accounts a ON a.id = s.account_id JOIN plans p ON p.id = s.plan_id
                JOIN prices r ON r.id = s.price_id LEFT JOIN plans n ON n.id = s.scheduled_plan_id
                """);
        if (planId != null) {
            query.where.append(" AND plan_id = :plan");
            query.params.put("plan", planId);
        }
        return query.list(Subscription.class, accountId, recordId, status, from, to, encoded,
                "stripe_subscription_id ILIKE :term ESCAPE '!' OR plan ILIKE :term ESCAPE '!'",
                page, pageSize, sortDirection);
    }

    // Exclude hosted documents, payment links and payment credentials from operator views.
    public record Invoice(UUID id, UUID accountId, String company, boolean deleted, UUID subscriptionId,
            String subscriptionStatus, String stripeInvoiceId, String invoiceNumber, String status,
            String currency, Long due, long paid, Long remaining, LocalDateTime createdAt,
            OffsetDateTime paymentFailedAt, boolean latestOpen) {}

    @GetMapping("/invoices")
    @PreAuthorize("@adminAuthorization.has('INVOICES_READ')")
    public AdminPage<Invoice> invoices(@RequestParam(required = false) UUID accountId,
            @RequestParam(required = false) UUID recordId, @RequestParam(required = false) UUID subscriptionId,
            @RequestParam(required = false) InvoiceStatus status,
            @RequestParam(required = false) LocalDate from, @RequestParam(required = false) LocalDate to,
            @RequestHeader(value = "X-Jexis-Search", required = false) String encoded,
            @RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "20") int pageSize,
            @RequestParam(defaultValue = "desc") String sortDirection) {
        var query = new Directory("""
                SELECT i.id, s.account_id, concat_ws(' ', a.first_name, a.last_name) AS company,
                       a.is_deleted AS deleted, i.subscription_id, s.status AS subscription_status,
                       i.stripe_invoice_id, i.invoice_number, i.status, i.currency, i.amount_due AS due,
                       i.amount_paid AS paid, i.amount_remaining AS remaining, i.created_at, i.payment_failed_at,
                       i.status = 'OPEN' AND NOT EXISTS (
                           SELECT 1 FROM invoices other WHERE other.subscription_id = i.subscription_id
                             AND other.status = 'OPEN' AND (other.created_at, other.id) > (i.created_at, i.id)
                       ) AS latest_open
                FROM invoices i JOIN subscriptions s ON s.id = i.subscription_id JOIN accounts a ON a.id = s.account_id
                """);
        if (subscriptionId != null) {
            query.where.append(" AND subscription_id = :sub");
            query.params.put("sub", subscriptionId);
        }
        return query.list(Invoice.class, accountId, recordId, status, from, to, encoded,
                "stripe_invoice_id ILIKE :term ESCAPE '!' OR invoice_number ILIKE :term ESCAPE '!'",
                page, pageSize, sortDirection);
    }

    private class Directory {
        final StringBuilder where;
        final Map<String, Object> params = new HashMap<>();

        Directory(String select) {
            where = new StringBuilder(" FROM (" + select + ") records WHERE true");
        }

        <T> AdminPage<T> list(Class<T> type, UUID account, UUID record, Enum<?> status,
                LocalDate from, LocalDate to, String encoded, String searchFields, int page, int size, String direction) {
            var paging = AdminQuery.page(page, size, Sort.unsorted());
            var order = AdminQuery.direction(direction);
            if (from != null && to != null && from.isAfter(to)) throw new AdminQuery.InvalidQuery();
            if (account != null) {
                where.append(" AND account_id = :account");
                params.put("account", account);
            }
            if (record != null) {
                where.append(" AND id = :record");
                params.put("record", record);
            }
            if (status != null) {
                where.append(" AND status = :status");
                params.put("status", status.name());
            }
            if (from != null) {
                where.append(" AND created_at >= :start");
                params.put("start", from.atStartOfDay());
            }
            if (to != null) {
                if (to.equals(LocalDate.MAX)) throw new AdminQuery.InvalidQuery();
                where.append(" AND created_at < :end");
                params.put("end", to.plusDays(1).atStartOfDay());
            }
            String term = AdminQuery.search(encoded, null);
            if (term != null) {
                where.append(" AND (company ILIKE :term ESCAPE '!' OR cast(id as text) ILIKE :term ESCAPE '!'")
                        .append(" OR cast(account_id as text) ILIKE :term ESCAPE '!' OR ").append(searchFields).append(")");
                params.put("term", "%" + AdminQuery.literal(term) + "%");
            }
            long count = db.sql("SELECT count(*)" + where).params(params).query(Long.class).single();
            var items = db.sql("SELECT *" + where + " ORDER BY created_at " + order + ", id " + order
                            + " LIMIT :size OFFSET :offset")
                    .params(params).param("size", size).param("offset", paging.getOffset()).query(type).list();
            return new AdminPage<>(items, page, size, count, (int) Math.ceil((double) count / size));
        }
    }
}
