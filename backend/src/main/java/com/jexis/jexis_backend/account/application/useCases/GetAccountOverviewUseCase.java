package com.jexis.jexis_backend.account.application.useCases;

import com.jexis.jexis_backend.account.application.dto.AccountOverviewResponse;
import com.jexis.jexis_backend.account.application.dto.AccountOverviewResponse.CardPurchases;
import com.jexis.jexis_backend.account.application.dto.AccountOverviewResponse.PurchaseDay;
import com.jexis.jexis_backend.account.application.dto.AccountOverviewResponse.TransferIssue;
import com.jexis.jexis_backend.transaction.infrastructure.TransactionRepository;
import com.jexis.jexis_backend.transaction.infrastructure.TransactionRepository.DailyCardPurchases;
import com.jexis.jexis_backend.wallet.domain.WalletCurrency;
import com.jexis.jexis_backend.wallet.infrastructure.WalletRepository;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.UUID;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class GetAccountOverviewUseCase {
    private static final int WINDOW_DAYS = 30;

    private final WalletRepository wallets;
    private final TransactionRepository transactions;

    @Transactional(readOnly = true)
    public AccountOverviewResponse execute(UUID accountId) {
        return summarize(accountId, LocalDateTime.now(ZoneOffset.UTC));
    }

    AccountOverviewResponse summarize(UUID accountId, LocalDateTime now) {
        var balance = wallets.summarizeAvailableBalance(accountId);
        var lastDay = now.toLocalDate();
        var firstDay = lastDay.minusDays(WINDOW_DAYS - 1);
        var end = lastDay.plusDays(1);
        var purchasesByDay = transactions.summarizeDailyCardPurchases(accountId, firstDay.atStartOfDay(), end.atStartOfDay())
                .stream().collect(Collectors.toMap(DailyCardPurchases::getDay, DailyCardPurchases::getAmount));
        var days = firstDay.datesUntil(end)
                .map(day -> new PurchaseDay(day, minorUnits(purchasesByDay.getOrDefault(day, BigDecimal.ZERO))))
                .toList();
        var total = purchasesByDay.values().stream().reduce(BigDecimal.ZERO, BigDecimal::add);
        var issues = transactions.findRecentTransferIssues(accountId, now.minusDays(WINDOW_DAYS), now, PageRequest.of(0, 3))
                .stream()
                .map(row -> new TransferIssue(row.getId(), row.getBankName(), row.getBankAccountLast4(),
                        row.getAmount().toString(), row.getCurrency(), row.getStatus()))
                .toList();

        return new AccountOverviewResponse(minorUnits(balance.getAvailableBalance()), WalletCurrency.DEFAULT,
                balance.getWalletCount(), new CardPurchases(minorUnits(total), days), issues);
    }

    private static String minorUnits(BigDecimal amount) {
        return amount.toBigIntegerExact().toString();
    }
}
