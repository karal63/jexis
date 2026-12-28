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

    public enum Granularity { DAY, WEEK, MONTH }
    public record Comparison(Period current, Period previous, Granularity granularity) {}
    public record Period(LocalDate from, LocalDate to, Counts counts, Subscriptions subscriptions,
                         Map<String, Long> plans, Map<String, BigDecimal> mrr,
                         Map<String, BigDecimal> revenue, Map<String, BigDecimal> volume, List<Point> series) {}
    public record Counts(long newCompanies, long activeCompanies, long failedPayments,
                         long transactions, long declines, long refunds, long disputes) {}
    public record Subscriptions(long active, long canceled, long pastDue, long payingCustomers) {}
    public record Point(LocalDate from, LocalDate to, long activeCompanies, Subscriptions subscriptions,
                        Map<String, BigDecimal> mrr, Map<String, BigDecimal> revenue,
                        Map<String, BigDecimal> volume, long transactions) {}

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
        var granularity = days <= 31 ? Granularity.DAY : days <= 120 ? Granularity.WEEK : Granularity.MONTH;
        var cutoffs = new ArrayList<LocalDate>();
        for (int i = 1; ; i++) {
            var next = switch (granularity) {
                case DAY -> from.plusDays(i);
                case WEEK -> from.plusWeeks(i);
                case MONTH -> from.plusMonths(i);
            };
            if (next.isAfter(to)) break;
            cutoffs.add(next);
        }
        cutoffs.add(to.plusDays(1));
        // Shift the actual boundaries so partial weeks and uneven months compare equal durations.
        var prior = cutoffs.stream().map(date -> date.minusDays(days)).toList();
        return new Comparison(period(from, cutoffs), period(from.minusDays(days), prior), granularity);
    }

    private static class Bucket {
        long activeCompanies;
        long transactions;
        long refunds;
        Subscriptions subscriptions = new Subscriptions(0, 0, 0, 0);
        final Map<String, BigDecimal> revenue = new TreeMap<>();
        final Map<String, BigDecimal> volume = new TreeMap<>();
        final Map<String, BigDecimal> mrr = new TreeMap<>();
    }

    private Period period(LocalDate from, List<LocalDate> cutoffs) {
        var buckets = new TreeMap<LocalDate, Bucket>();
        cutoffs.forEach(end -> buckets.put(end, new Bucket()));
        var end = buckets.lastKey();
        var bounds = Map.of("start", from.atStartOfDay(), "end", end.atStartOfDay());

        // Sum flows by UTC day first, then assign to the first exclusive cutoff after that day.
        var revenue = new TreeMap<String, BigDecimal>();
        db.sql("""
                SELECT (coalesce(paid_at AT TIME ZONE 'UTC', created_at))::date AS day,
                       upper(currency), sum(amount_paid)
                FROM invoices WHERE status = 'PAID'
                  AND coalesce(paid_at, created_at AT TIME ZONE 'UTC') >= cast(:start AS timestamp) AT TIME ZONE 'UTC'
                  AND coalesce(paid_at, created_at AT TIME ZONE 'UTC') < cast(:end AS timestamp) AT TIME ZONE 'UTC'
                GROUP BY 1, 2
                """).params(bounds).query(rs -> {
            var bucket = buckets.higherEntry(rs.getObject(1, LocalDate.class)).getValue();
            bucket.revenue.merge(rs.getString(2), rs.getBigDecimal(3), BigDecimal::add);
            revenue.merge(rs.getString(2), rs.getBigDecimal(3), BigDecimal::add);
        });
        var volume = new TreeMap<String, BigDecimal>();
        db.sql("""
                SELECT created_at::date, upper(currency), count(*),
                       count(*) FILTER (WHERE type = 'CARD_REFUND' AND status = 'COMPLETED'),
                       sum(abs(amount::numeric)) FILTER (WHERE status = 'COMPLETED')
                FROM transactions WHERE created_at >= :start AND created_at < :end GROUP BY 1, 2
                """).params(bounds).query(rs -> {
            var bucket = buckets.higherEntry(rs.getObject(1, LocalDate.class)).getValue();
            bucket.transactions += rs.getLong(3);
            bucket.refunds += rs.getLong(4);
            var completed = rs.getBigDecimal(5);
            if (completed != null) {
                bucket.volume.merge(rs.getString(2), completed, BigDecimal::add);
                volume.merge(rs.getString(2), completed, BigDecimal::add);
            }
        });

        db.sql("""
                SELECT cutoff, count(a.id)
                FROM unnest(ARRAY[:cutoffs]::date[]) AS dates(cutoff)
                LEFT JOIN accounts a ON a.created_at < cutoff AND (NOT a.is_deleted OR a.deleted_at >= cutoff)
                GROUP BY cutoff
                """).param("cutoffs", cutoffs).query(rs -> {
            buckets.get(rs.getObject(1, LocalDate.class)).activeCompanies = rs.getLong(2);
        });
        var plans = snapshots(buckets);
        var last = buckets.lastEntry().getValue();
        var counts = db.sql("""
                SELECT (SELECT count(*) FROM accounts WHERE created_at >= :start AND created_at < :end) AS new_companies,
                       :active AS active_companies,
                       (SELECT count(*) FROM invoices WHERE first_payment_failure >= cast(:start AS timestamp) AT TIME ZONE 'UTC'
                            AND first_payment_failure < cast(:end AS timestamp) AT TIME ZONE 'UTC') AS failed_payments,
                       :transactions AS transactions,
                       (SELECT count(*) FROM authorizations WHERE approved = false
                            AND created_at >= :start AND created_at < :end) AS declines,
                       :refunds AS refunds,
                       (SELECT count(*) FROM disputes WHERE created_at >= :start AND created_at < :end) AS disputes
                """).params(bounds).param("active", last.activeCompanies)
                .param("transactions", buckets.values().stream().mapToLong(b -> b.transactions).sum())
                .param("refunds", buckets.values().stream().mapToLong(b -> b.refunds).sum())
                .query(Counts.class).single();

        var series = new ArrayList<Point>();
        var start = from;
        for (var cutoff : cutoffs) {
            var b = buckets.get(cutoff);
            series.add(new Point(start, cutoff.minusDays(1), b.activeCompanies, b.subscriptions,
                    b.mrr, b.revenue, b.volume, b.transactions));
            start = cutoff;
        }
        return new Period(from, end.minusDays(1), counts, last.subscriptions, plans, last.mrr, revenue, volume, series);
    }

    private record Group(LocalDate cutoff, String code, String name, String currency, long active,
                         long canceled, long pastDue, long paying, BigDecimal monthly) {}

    // Reconstruct each field independently from its first subsequent audit change.
    // Only changed records need history lookups. The number of queries is independent of range length.
    private Map<String, Long> snapshots(NavigableMap<LocalDate, Bucket> buckets) {
        var groups = db.sql("""
                WITH dates AS (SELECT unnest(ARRAY[:cutoffs]::date[]) AS cutoff),
                changes AS (
                    SELECT cutoff, resource_id,
                        (array_agg(changes #>> '{status,before}' ORDER BY created_at, id)
                            FILTER (WHERE changes #>> '{status,before}' IS NOT NULL))[1] AS old_status,
                        (array_agg(changes #>> '{priceId,before}' ORDER BY created_at, id)
                            FILTER (WHERE changes #>> '{priceId,before}' IS NOT NULL))[1]::uuid AS old_price
                    FROM audit_logs JOIN dates ON created_at >= cutoff::timestamp AT TIME ZONE 'UTC'
                    WHERE resource_type = 'SUBSCRIPTION' AND action = 'SUBSCRIPTION_CHANGED'
                    GROUP BY cutoff, resource_id
                ), snapshot AS (
                    SELECT d.cutoff, s.account_id, coalesce(c.old_status,
                          CASE WHEN s.status = 'CANCELED' AND s.canceled_at >= d.cutoff THEN 'ACTIVE' ELSE s.status END) AS status,
                          coalesce(c.old_price, s.price_id) AS price_id
                    FROM dates d JOIN subscriptions s ON s.created_at < d.cutoff
                    LEFT JOIN changes c ON c.resource_id = s.id AND c.cutoff = d.cutoff
                )
                SELECT s.cutoff, p.code, p.name, upper(r.currency) AS currency,
                    count(*) FILTER (WHERE s.status = 'ACTIVE') AS active,
                    count(*) FILTER (WHERE s.status = 'CANCELED') AS canceled,
                    count(*) FILTER (WHERE s.status = 'PAST_DUE') AS past_due,
                    count(DISTINCT s.account_id) FILTER (WHERE s.status = 'ACTIVE' AND r.unit_amount > 0) AS paying,
                    sum(r.unit_amount::numeric * CASE lower(r.interval)
                            WHEN 'year' THEN 1 WHEN 'month' THEN 12 WHEN 'week' THEN 52 WHEN 'day' THEN 365 END
                            / nullif(r.interval_count, 0) / 12) FILTER (WHERE s.status = 'ACTIVE') AS monthly
                FROM snapshot s JOIN prices r ON r.id = s.price_id JOIN plans p ON p.id = r.plan_id
                GROUP BY s.cutoff, GROUPING SETS ((), (p.code, p.name, upper(r.currency)))
                """).param("cutoffs", buckets.navigableKeySet()).query(Group.class).list();
        var plans = new TreeMap<String, Long>();
        for (var group : groups) {
            var bucket = buckets.get(group.cutoff());
            if (group.code() == null) {
                bucket.subscriptions = new Subscriptions(group.active(), group.canceled(), group.pastDue(), group.paying());
            } else if (group.active() > 0) {
                if (group.cutoff().equals(buckets.lastKey()))
                    plans.merge(group.name() + " (" + group.code() + ")", group.active(), Long::sum);
                if (group.monthly() != null) bucket.mrr.merge(group.currency(), group.monthly(), BigDecimal::add);
            }
        }
        buckets.values().forEach(b -> b.mrr.replaceAll((currency, amount) -> amount.setScale(0, RoundingMode.HALF_UP)));
        return plans;
    }
}
