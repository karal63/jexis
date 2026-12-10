package com.jexis.jexis_backend.account.application.useCases;

import com.jexis.jexis_backend.account.application.dto.AccountOverviewResponse;
import com.jexis.jexis_backend.account.application.dto.AccountOverviewResponse.CardPurchases;
import com.jexis.jexis_backend.account.application.dto.AccountOverviewResponse.CashFlow;
import com.jexis.jexis_backend.account.application.dto.AccountOverviewResponse.PendingTransfer;
import com.jexis.jexis_backend.account.application.dto.AccountOverviewResponse.PendingTransferGroup;
import com.jexis.jexis_backend.account.application.dto.AccountOverviewResponse.PendingTransfers;
import com.jexis.jexis_backend.account.application.dto.AccountOverviewResponse.PurchaseDay;
import com.jexis.jexis_backend.account.application.dto.AccountOverviewResponse.TransferIssue;
import com.jexis.jexis_backend.account.application.dto.AccountOverviewResponse.WalletBalance;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionDirection;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionType;
import com.jexis.jexis_backend.transaction.infrastructure.TransactionRepository;
import com.jexis.jexis_backend.transaction.infrastructure.TransactionRepository.CashFlowByDirection;
import com.jexis.jexis_backend.transaction.infrastructure.TransactionRepository.DailyCardPurchases;
import com.jexis.jexis_backend.transaction.infrastructure.TransactionRepository.PendingTransferTotal;
import com.jexis.jexis_backend.wallet.domain.WalletCurrency;
import com.jexis.jexis_backend.wallet.infrastructure.WalletRepository;
import java.math.BigDecimal;
import java.math.BigInteger;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class GetAccountOverviewUseCase {
    private static final int WINDOW_DAYS = 30;
    private static final PageRequest TRANSFER_PREVIEW = PageRequest.of(0, 3);

    private final WalletRepository wallets;
    private final TransactionRepository transactions;

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public AccountOverviewResponse execute(UUID accountId) {
        return summarize(accountId, LocalDateTime.now(ZoneOffset.UTC));
    }

    AccountOverviewResponse summarize(UUID accountId, LocalDateTime now) {
        var balances = wallets.findOverviewBalances(accountId);
        var available = balances.isEmpty() ? BigDecimal.ZERO : balances.get(0).getAccountBalance();
        var walletBalances = balances.stream()
                .map(wallet -> new WalletBalance(wallet.getId(), wallet.getName(),
                        wallet.getAvailableBalance().toString(), wallet.getCurrency()))
                .toList();
        var lastDay = now.toLocalDate();
        var firstDay = lastDay.minusDays(WINDOW_DAYS - 1);
        var end = lastDay.plusDays(1);
        var startTime = firstDay.atStartOfDay();
        var endTime = end.atStartOfDay();
        var purchasesByDay = transactions.summarizeDailyCardPurchases(accountId, startTime, endTime)
                .stream().collect(Collectors.toMap(DailyCardPurchases::getDay, DailyCardPurchases::getAmount));
        var days = firstDay.datesUntil(end)
                .map(day -> new PurchaseDay(day, minorUnits(purchasesByDay.getOrDefault(day, BigDecimal.ZERO))))
                .toList();
        var total = purchasesByDay.values().stream().reduce(BigDecimal.ZERO, BigDecimal::add);
        var issues = transactions.findRecentTransferIssues(accountId, now.minusDays(WINDOW_DAYS), now, TRANSFER_PREVIEW)
                .stream()
                .map(row -> new TransferIssue(row.getId(), row.getBankName(), row.getBankAccountLast4(),
                        row.getAmount().toString(), row.getCurrency(), row.getStatus()))
                .toList();

        return new AccountOverviewResponse(minorUnits(available), WalletCurrency.DEFAULT, balances.size(),
                walletBalances, new CardPurchases(minorUnits(total), days), cashFlow(accountId, startTime, endTime),
                pendingTransfers(accountId), issues);
    }

    private CashFlow cashFlow(UUID accountId, LocalDateTime start, LocalDateTime end) {
        var amounts = transactions.summarizeCashFlow(accountId, start, end).stream()
                .collect(Collectors.toMap(CashFlowByDirection::getDirection, CashFlowByDirection::getAmount));
        var incoming = amounts.getOrDefault(TransactionDirection.CREDIT, BigDecimal.ZERO);
        var outgoing = amounts.getOrDefault(TransactionDirection.DEBIT, BigDecimal.ZERO);
        return new CashFlow(minorUnits(incoming), minorUnits(outgoing), minorUnits(incoming.subtract(outgoing)));
    }

    private PendingTransfers pendingTransfers(UUID accountId) {
        var totals = transactions.summarizePendingTransfers(accountId).stream()
                .collect(Collectors.toMap(PendingTransferTotal::getType, total -> total));
        return new PendingTransfers(pendingGroup(accountId, totals.get(TransactionType.INBOUND_TRANSFER)),
                pendingGroup(accountId, totals.get(TransactionType.OUTBOUND_TRANSFER)));
    }

    private PendingTransferGroup pendingGroup(UUID accountId, PendingTransferTotal total) {
        if (total == null) return new PendingTransferGroup(0, "0", List.of());

        var items = transactions.findPendingTransfers(accountId, total.getType(), TRANSFER_PREVIEW).stream()
                .map(row -> new PendingTransfer(row.getId(), row.getBankName(), row.getBankAccountLast4(),
                        BigInteger.valueOf(row.getAmount()).abs().toString(), row.getCurrency(), row.expectedArrivalDay()))
                .toList();
        return new PendingTransferGroup(total.getCount(), minorUnits(total.getAmount()), items);
    }

    private static String minorUnits(BigDecimal amount) {
        return amount.toBigIntegerExact().toString();
    }
}
