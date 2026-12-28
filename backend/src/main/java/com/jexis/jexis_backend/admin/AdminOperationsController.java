package com.jexis.jexis_backend.admin;

import com.jexis.jexis_backend.emailService.infrastructure.messaging.RabbitMQConfig;
import java.time.*;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.amqp.core.AmqpAdmin;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Sort;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/admin/operations")
@RequiredArgsConstructor
public class AdminOperationsController {
    private final JdbcClient db;
    private final Optional<AmqpAdmin> rabbit;

    @Value("${application.email.outbox.enabled:true}")
    private boolean outboxEnabled;
    @Value("${application.wallet.funding-cron:-}")
    private String fundingCron;

    public record Snapshot(OffsetDateTime checkedAt, List<String> alerts, long recentWebhookFailures,
                           List<Job> jobs, Outbox outbox, Long queued, Long deadLetters) {}
    public record Outbox(long pending, long retrying, OffsetDateTime oldest) {}
    public record Job(String job, String status, OffsetDateTime startedAt, OffsetDateTime finishedAt,
                      long failures, OffsetDateTime lastFailureAt, String reason) {}
    public record Failure(String id, String eventId, String eventType, OffsetDateTime failedAt, String reason) {}

    @GetMapping
    @PreAuthorize("@adminAuthorization.has('OPERATIONS_READ')")
    public Snapshot overview() {
        // Never hold a database transaction while contacting the broker.
        var queued = depth(RabbitMQConfig.QUEUE);
        var dead = depth(RabbitMQConfig.DEAD_QUEUE);
        var now = OffsetDateTime.now(ZoneOffset.UTC);
        var since = now.minusMinutes(15);
        var failures = db.sql("SELECT count(*) FROM stripe_webhook_failures WHERE failed_at >= :since")
                .param("since", since).query(Long.class).single();
        var outbox = db.sql("""
                SELECT count(*) AS pending, count(*) FILTER (WHERE attempts > 0) AS retrying, min(created_at) AS oldest
                FROM email_outbox
                """).query(Outbox.class).single();
        var jobs = jobs();
        var alerts = new ArrayList<String>();
        if (failures > 0) alerts.add("WEBHOOK");
        if (jobs.stream().anyMatch(j -> j.status().equals("FAILED") ||
                j.lastFailureAt() != null && !j.lastFailureAt().isBefore(since))) alerts.add("JOB");
        if (jobs.stream().anyMatch(j -> j.status().equals("RUNNING") && j.startedAt().isBefore(since)))
            alerts.add("LONG_RUNNING");
        if (queued == null || dead == null) alerts.add("BROKER");
        if (dead != null && dead > 0) alerts.add("DELIVERY");
        if (outbox.pending() + (queued == null ? 0 : queued) >= 100 ||
                outbox.oldest() != null && outbox.oldest().isBefore(since)) alerts.add("BACKLOG");
        return new Snapshot(now, alerts, failures, jobs, outbox, queued, dead);
    }

    private List<Job> jobs() {
        var enabled = new LinkedHashMap<String, Boolean>();
        enabled.put("EmailOutboxScheduler.publish", outboxEnabled);
        enabled.put("DisputeSubmissionScheduler.poll", true);
        enabled.put("InvitationExpiry.expireDue", true);
        enabled.put("ReceivedCreditReconciliation.reconcile", !"-".equals(fundingCron));
        var runs = new HashMap<String, Job>();
        for (var job : db.sql("SELECT * FROM job_monitor").query(Job.class).list()) runs.put(job.job(), job);
        return enabled.entrySet().stream().map(entry -> {
            var name = entry.getKey();
            if (entry.getValue() && runs.containsKey(name)) return runs.get(name);
            return new Job(name, entry.getValue() ? "WAITING" : "DISABLED", null, null, 0, null, null);
        }).toList();
    }

    private Long depth(String queue) {
        try {
            return rabbit.map(admin -> admin.getQueueInfo(queue)).map(info -> info.getMessageCount()).orElse(null);
        } catch (RuntimeException unavailable) {
            return null;
        }
    }

    @GetMapping("/webhook-failures")
    @PreAuthorize("@adminAuthorization.has('OPERATIONS_READ')")
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public AdminPage<Failure> webhookFailures(@RequestParam(defaultValue = "1") int page,
                                               @RequestParam(defaultValue = "20") int pageSize) {
        var request = AdminQuery.page(page, pageSize, Sort.unsorted());
        var total = db.sql("SELECT count(*) FROM stripe_webhook_failures").query(Long.class).single();
        var items = db.sql("""
                SELECT id::text AS id, event_id, event_type, failed_at, reason FROM stripe_webhook_failures
                ORDER BY failed_at DESC, stripe_webhook_failures.id DESC LIMIT :limit OFFSET :offset
                """).param("limit", pageSize).param("offset", request.getOffset()).query(Failure.class).list();
        return new AdminPage<>(items, page, pageSize, total, (int) Math.ceil((double) total / pageSize));
    }
}
