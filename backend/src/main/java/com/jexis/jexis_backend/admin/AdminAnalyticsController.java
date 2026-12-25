package com.jexis.jexis_backend.admin;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/admin/analytics")
@RequiredArgsConstructor
public class AdminAnalyticsController {
    private final JdbcClient db;

    public record Comparison(Period current, Period previous) {}
    public record Period(LocalDate from, LocalDate to, Counts counts, Subscriptions subscriptions,
                         Map<String, Long> plans, Map<String, BigDecimal> mrr,
                         Map<String, BigDecimal> revenue, Map<String, BigDecimal> volume) {}
    public record Counts(long newCompanies, long activeCompanies, long failedPayments,
                         long transactions, long declines, long refunds, long disputes) {}
    public record Subscriptions(long active, long canceled, long pastDue, long payingCustomers) {}

    @GetMapping
    @PreAuthorize("@adminAuthorization.has('ANALYTICS_READ')")
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Comparison overview(@RequestParam(required = false) LocalDate from,
                               @RequestParam(required = false) LocalDate to) {
        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        if (to == null) to = today;
        if (from == null) from = to.minusDays(29);
        long days = ChronoUnit.DAYS.between(from, to) + 1;
        if (days < 1 || days > 366 || from.getYear() < 2 || to.isAfter(today))
            throw new AdminQuery.InvalidQuery();
        return new Comparison(period(from, to), period(from.minusDays(days), from.minusDays(1)));
    }

    private Period period(LocalDate from, LocalDate to) {
        var start = from.atStartOfDay();
        var end = to.plusDays(1).atStartOfDay();
        var bounds = Map.of("start", start, "end", end);
        var counts = db.sql("""
                SELECT (SELECT count(*) FROM accounts WHERE created_at >= :start AND created_at < :end) AS new_companies,
                       (SELECT count(*) FROM accounts WHERE created_at < :end
                            AND (NOT is_deleted OR deleted_at >= :end)) AS active_companies,
                       (SELECT count(*) FROM invoices WHERE first_payment_failure >= cast(:start AS timestamp) AT TIME ZONE 'UTC'
                            AND first_payment_failure < cast(:end AS timestamp) AT TIME ZONE 'UTC') AS failed_payments,
                       count(*) AS transactions,
                       (SELECT count(*) FROM authorizations WHERE approved = false
                            AND created_at >= :start AND created_at < :end) AS declines,
                       count(*) FILTER (WHERE type = 'CARD_REFUND' AND status = 'COMPLETED') AS refunds,
                       (SELECT count(*) FROM disputes WHERE created_at >= :start AND created_at < :end) AS disputes
                FROM transactions WHERE created_at >= :start AND created_at < :end
                """).params(bounds).query(Counts.class).single();

        var revenue = money(db.sql("""
                SELECT upper(currency), sum(amount_paid) FROM invoices WHERE status = 'PAID'
                  AND coalesce(paid_at, created_at AT TIME ZONE 'UTC') >= cast(:start AS timestamp) AT TIME ZONE 'UTC'
                  AND coalesce(paid_at, created_at AT TIME ZONE 'UTC') < cast(:end AS timestamp) AT TIME ZONE 'UTC'
                GROUP BY upper(currency)
                """).params(bounds));
        var volume = money(db.sql("""
                SELECT upper(currency), sum(abs(amount::numeric)) FROM transactions
                WHERE created_at >= :start AND created_at < :end AND status = 'COMPLETED'
                GROUP BY upper(currency)
                """).params(bounds));

        var plans = new TreeMap<String, Long>();
        var mrr = new TreeMap<String, BigDecimal>();
        // Undo the first subsequent change to each field independently. A later plan switch
        // or cancellation must not rewrite earlier period-end snapshots.
        var groups = db.sql("""
                WITH snapshot AS MATERIALIZED (
                    SELECT s.account_id,
                      coalesce((SELECT changes #>> '{status,before}' FROM audit_logs
                          WHERE account_id = s.account_id AND resource_type = 'SUBSCRIPTION' AND resource_id = s.id
                            AND action = 'SUBSCRIPTION_CHANGED' AND created_at >= cast(:end AS timestamp) AT TIME ZONE 'UTC'
                            AND changes #>> '{status,before}' IS NOT NULL ORDER BY created_at, id LIMIT 1),
                          CASE WHEN s.status = 'CANCELED' AND s.canceled_at >= :end THEN 'ACTIVE' ELSE s.status END) AS status,
                      coalesce((SELECT (changes #>> '{priceId,before}')::uuid FROM audit_logs
                          WHERE account_id = s.account_id AND resource_type = 'SUBSCRIPTION' AND resource_id = s.id
                            AND action = 'SUBSCRIPTION_CHANGED' AND created_at >= cast(:end AS timestamp) AT TIME ZONE 'UTC'
                            AND changes #>> '{priceId,before}' IS NOT NULL ORDER BY created_at, id LIMIT 1),
                          s.price_id) AS price_id
                    FROM subscriptions s WHERE s.created_at < :end
                )
                SELECT p.code, p.name, upper(r.currency) AS currency,
                    count(*) FILTER (WHERE s.status = 'ACTIVE') AS active,
                    count(*) FILTER (WHERE s.status = 'CANCELED') AS canceled,
                    count(*) FILTER (WHERE s.status = 'PAST_DUE') AS past_due,
                    count(DISTINCT s.account_id) FILTER (WHERE s.status = 'ACTIVE' AND r.unit_amount > 0) AS paying,
                    sum(r.unit_amount::numeric * CASE lower(r.interval)
                            WHEN 'year' THEN 1 WHEN 'month' THEN 12 WHEN 'week' THEN 52 WHEN 'day' THEN 365 END
                            / nullif(r.interval_count, 0) / 12) FILTER (WHERE s.status = 'ACTIVE') AS monthly
                FROM snapshot s JOIN prices r ON r.id = s.price_id JOIN plans p ON p.id = r.plan_id
                GROUP BY GROUPING SETS ((), (p.code, p.name, upper(r.currency)))
                """).param("end", end).query(Group.class).list();
        for (var group : groups) {
            if (group.code() == null || group.active() == 0) continue;
            plans.merge(group.name() + " (" + group.code() + ")", group.active(), Long::sum);
            if (group.monthly() != null) mrr.merge(group.currency(), group.monthly(), BigDecimal::add);
        }
        mrr.replaceAll((currency, amount) -> amount.setScale(0, RoundingMode.HALF_UP));
        var totals = groups.stream().filter(group -> group.code() == null).findFirst().orElseThrow();
        return new Period(from, to, counts, new Subscriptions(totals.active(), totals.canceled(),
                totals.pastDue(), totals.paying()), plans, mrr, revenue, volume);
    }

    private record Group(String code, String name, String currency, long active, long canceled,
                         long pastDue, long paying, BigDecimal monthly) {}

    private Map<String, BigDecimal> money(JdbcClient.StatementSpec query) {
        var result = new TreeMap<String, BigDecimal>();
        query.query(rs -> { result.put(rs.getString(1), rs.getBigDecimal(2)); });
        return result;
    }
}
