package com.jexis.jexis_backend.operations;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.util.ClassUtils;

@Aspect
@Component
@RequiredArgsConstructor
@Slf4j
// The H2 test profile builds only the entity schema, without PostgreSQL monitoring tables.
@ConditionalOnProperty(name = "spring.datasource.driver-class-name", havingValue = "org.postgresql.Driver", matchIfMissing = true)
@Order(100) // Include transaction commit failures and write outside the job transaction.
public class JobMonitor {
    private final JdbcClient db;

    @Around("@annotation(org.springframework.scheduling.annotation.Scheduled)")
    public Object observe(ProceedingJoinPoint call) throws Throwable {
        String job = ClassUtils.getUserClass(call.getTarget()).getSimpleName() + "." + call.getSignature().getName();
        var started = OffsetDateTime.now(ZoneOffset.UTC).truncatedTo(ChronoUnit.MICROS);
        try {
            db.sql("""
                    INSERT INTO job_monitor(job, started_at, status) VALUES (:job, :started, 'RUNNING')
                    ON CONFLICT (job) DO UPDATE SET started_at = excluded.started_at, finished_at = null, status = 'RUNNING'
                    WHERE job_monitor.started_at < excluded.started_at
                    """).param("job", job).param("started", started).update();
        } catch (RuntimeException unavailable) {
            log.warn("Cannot record start of {}", job);
        }

        String reason = null;
        try {
            // Batch workers return the number of items they could not process.
            Object result = call.proceed();
            if (result instanceof Integer failures && failures > 0) reason = "ITEM_FAILURES";
            return result;
        } catch (Throwable failure) {
            reason = failure.getClass().getSimpleName();
            throw failure;
        } finally {
            finish(job, started, reason);
        }
    }

    private void finish(String job, OffsetDateTime started, String reason) {
        if (reason != null) log.error("Scheduled job failed: job={}, reason={}", job, reason);
        try {
            // Concurrent replicas can finish out of order. Count every failed run,
            // but only the latest start may change the displayed execution status.
            db.sql("""
                    UPDATE job_monitor SET
                        finished_at = CASE WHEN started_at = :started THEN now() ELSE finished_at END,
                        status = CASE WHEN started_at = :started THEN :status ELSE status END,
                        failures = failures + :increment,
                        last_failure_at = CASE WHEN :increment = 1 THEN now() ELSE last_failure_at END,
                        reason = coalesce(:reason, reason)
                    WHERE job = :job
                    """).param("job", job).param("started", started)
                    .param("status", reason == null ? "SUCCESS" : "FAILED")
                    .param("increment", reason == null ? 0 : 1).param("reason", reason).update();
        } catch (RuntimeException unavailable) {
            log.warn("Cannot record completion of {}", job);
        }
    }
}
