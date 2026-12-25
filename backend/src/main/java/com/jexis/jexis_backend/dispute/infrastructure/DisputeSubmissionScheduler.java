package com.jexis.jexis_backend.dispute.infrastructure;

import com.jexis.jexis_backend.dispute.application.useCases.ProcessDisputeSubmission;
import java.time.Instant;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;

@Configuration(proxyBeanMethods = false)
@EnableScheduling
@RequiredArgsConstructor
@Slf4j
public class DisputeSubmissionScheduler {
    private final DisputeSubmissionRepository submissions;
    private final ProcessDisputeSubmission processor;

    @Bean(defaultCandidate = false)
    ThreadPoolTaskScheduler disputeTaskScheduler() {
        var scheduler = new ThreadPoolTaskScheduler();
        scheduler.setThreadNamePrefix("dispute-worker-");
        return scheduler;
    }

    @Scheduled(scheduler = "disputeTaskScheduler", fixedDelayString = "${application.disputes.poll-delay:5000}")
    public int poll() {
        int failures = 0;
        for (var transactionId : submissions.findDue(Instant.now(), PageRequest.of(0, 10))) {
            try {
                processor.process(transactionId);
            } catch (RuntimeException ex) {
                failures++;
                log.error("Dispute processing failed for transaction {} ({})", transactionId, ex.getClass().getSimpleName());
            }
        }
        return failures;
    }
}
