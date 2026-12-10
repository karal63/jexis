package com.jexis.jexis_backend.account.application.dto;

import com.jexis.jexis_backend.transaction.domain.enums.TransactionStatus;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public record AccountOverviewResponse(
        String availableBalance,
        String currency,
        long walletCount,
        CardPurchases cardPurchases,
        List<TransferIssue> transferIssues) {

    // Amount strings carry exact minor units, including totals above the JavaScript safe integer limit.
    public record CardPurchases(String total, List<PurchaseDay> days) {}

    public record PurchaseDay(LocalDate date, String amount) {}

    public record TransferIssue(UUID id, String bankName, String bankAccountLast4,
                                String amount, String currency, TransactionStatus status) {}
}
