package com.jexis.jexis_backend.transaction.infrastructure;

import com.jexis.jexis_backend.transaction.application.useCases.SynchronizeReceivedCredit;
import com.jexis.jexis_backend.wallet.infrastructure.WalletRepository;
import com.stripe.StripeClient;
import com.stripe.exception.StripeException;
import com.stripe.net.RequestOptions;
import com.stripe.param.treasury.ReceivedCreditListParams;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;

@Configuration(proxyBeanMethods = false)
@EnableScheduling
@RequiredArgsConstructor
@Slf4j
public class ReceivedCreditReconciliation {
    private final WalletRepository wallets;
    private final StripeClient stripe;
    private final SynchronizeReceivedCredit credits;

    @Bean(defaultCandidate = false)
    ThreadPoolTaskScheduler fundingScheduler() {
        var scheduler = new ThreadPoolTaskScheduler();
        scheduler.setThreadNamePrefix("wallet-funding-");
        return scheduler;
    }

    @Scheduled(scheduler = "fundingScheduler", cron = "${application.wallet.funding-cron:-}")
    public int reconcile() {
        int failures = 0;
        long cutoff = Instant.now().minus(7, ChronoUnit.DAYS).getEpochSecond();
        var page = wallets.findFundingWallets(PageRequest.of(0, 100));
        while (true) {
            for (var wallet : page) {
                try {
                    failures += reconcileWallet(wallet, cutoff);
                } catch (StripeException | RuntimeException ex) {
                    failures++;
                    log.error("Credit listing failed for {} ({})", wallet.getFinancialId(), ex.getClass().getSimpleName());
                }
            }
            if (!page.hasNext()) return failures;
            page = wallets.findFundingWallets(page.nextPageable());
        }
    }

    private int reconcileWallet(WalletRepository.FundingWallet wallet, long cutoff) throws StripeException {
        int failures = 0;
        var params = ReceivedCreditListParams.builder().setFinancialAccount(wallet.getFinancialId()).setLimit(100L).build();
        var options = RequestOptions.builder().setStripeAccount(wallet.getConnectId()).build();
        var result = stripe.v1().treasury().receivedCredits().list(params, options);
        // Stripe lists newest first. Process each credit in its own transaction so retries are isolated.
        for (var credit : result.autoPagingIterable()) {
            if (credit.getCreated() != null && credit.getCreated() < cutoff) break;
            try {
                credits.synchronize(wallet.getConnectId(), credit);
            } catch (RuntimeException ex) {
                failures++;
                log.error("Credit reconciliation failed for {} ({})", credit.getId(), ex.getClass().getSimpleName());
            }
        }
        return failures;
    }
}
