package com.jexis.jexis_backend.transaction.application.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.jexis.jexis_backend.dispute.application.dto.DisputeSummary;
import com.jexis.jexis_backend.transaction.domain.entities.Transaction;
import com.jexis.jexis_backend.transaction.domain.enums.PaymentMethod;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionDirection;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionStatus;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionType;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;

public record AccountTransactionResponseDto(
        UUID id,
        TransactionType type,
        String amount,
        String currency,
        String merchantAmount,
        String merchantCurrency,
        TransactionStatus status,
        TransactionDirection direction,
        String bankName,
        String bankAccountLast4,
        PaymentMethod paymentMethod,
        String merchantName,
        String merchantCategory,
        String merchantCity,
        String merchantCountry,
        WalletSummary wallet,
        CardSummary card,
        LocalDateTime createdAt,
        LocalDate expectedArrivalDate,
        @JsonInclude(JsonInclude.Include.NON_NULL) DisputeSummary dispute) {

    public record WalletSummary(UUID id, String name, boolean deleted) {}

    public record CardSummary(UUID id, String last4, boolean deleted) {}

    public static AccountTransactionResponseDto from(Transaction transaction) {
        return from(transaction, null);
    }

    public static AccountTransactionResponseDto from(Transaction transaction, DisputeSummary dispute) {
        var wallet = transaction.getWallet();
        var card = transaction.getCard();
        var merchantAmount = transaction.getMerchantAmount();
        // Decimal strings preserve signed 64-bit minor units in JavaScript clients.
        return new AccountTransactionResponseDto(transaction.getId(), transaction.getType(),
                transaction.getAmount().toString(), transaction.getCurrency(),
                merchantAmount == null ? null : merchantAmount.toString(), transaction.getMerchantCurrency(),
                transaction.getStatus(), transaction.getDirection(), transaction.getBankName(),
                transaction.getBankAccountLast4(), transaction.getPaymentMethod(), transaction.getMerchantName(),
                transaction.getMerchantCategory(), transaction.getMerchantCity(), transaction.getMerchantCountry(),
                new WalletSummary(wallet.getId(), wallet.getName(), Boolean.TRUE.equals(wallet.getIsDeleted())),
                card == null ? null : new CardSummary(card.getId(), card.getLast4(), Boolean.TRUE.equals(card.getIsDeleted())),
                transaction.getCreatedAt(), transaction.expectedArrivalDay(), dispute);
    }
}
