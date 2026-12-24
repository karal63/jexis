package com.jexis.jexis_backend.admin;

import java.time.OffsetDateTime;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/admin")
@RequiredArgsConstructor
public class AdminFinanceController {
    private final FinancialInvestigation queries;

    public record Transfer(UUID id, UUID accountId, UUID walletId, String walletName, UUID commandId,
            UUID externalAccountId, UUID transactionId, String stripeTransferId, String stripeTransactionId,
            String stripeAccountId, String financialAccountId, String destinationId, String bankName,
            String last4, String type, Long requestedAmount, String requestedCurrency, Long amount,
            String currency, OffsetDateTime createdAt, OffsetDateTime cutoffAt, OffsetDateTime expectedArrivalDate,
            String status, boolean mismatch, boolean reconcile) {}

    @GetMapping("/transfers")
    @PreAuthorize("@adminAuthorization.has('TRANSFERS_READ')")
    public AdminPage<Transfer> transfers(@RequestParam(required = false) UUID accountId,
            @RequestParam(required = false) UUID recordId, @RequestParam(required = false) UUID transactionId,
            @RequestParam(required = false) UUID walletId, @RequestParam(required = false) UUID externalAccountId,
            @RequestParam(required = false) String status, @RequestParam(required = false) String type,
            @RequestHeader(value = "X-Jexis-Search", required = false) String encoded,
            @RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "20") int pageSize,
            @RequestParam(defaultValue = "desc") String sortDirection) {
        return queries.transfers(accountId, recordId, transactionId, walletId, externalAccountId, status, type,
                AdminQuery.search(encoded, null), page, pageSize, sortDirection);
    }

    public record Event(UUID id, UUID accountId, UUID recordId, String source, String event,
            OffsetDateTime createdAt, String status, Boolean approved, String declineReason,
            Long amount, String currency, String merchantName) {}

    @GetMapping("/financial-activity")
    @PreAuthorize("@adminAuthorization.has('FINANCIAL_ACTIVITY_READ')")
    public AdminPage<Event> activity(@RequestParam(required = false) UUID accountId,
            @RequestParam(required = false) UUID recordId, @RequestParam(required = false) UUID walletId,
            @RequestParam(required = false) UUID cardId, @RequestParam(required = false) UUID authorizationId,
            @RequestParam(required = false) UUID transactionId, @RequestParam(required = false) UUID commandId,
            @RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "20") int pageSize,
            @RequestParam(defaultValue = "desc") String sortDirection) {
        return queries.activity(accountId, recordId, walletId, cardId, authorizationId, transactionId,
                commandId, page, pageSize, sortDirection);
    }

    public record Review(UUID id, UUID accountId, UUID ownerId, String source, String issue, String status,
            OffsetDateTime createdAt, Long amount, String currency, boolean reconcile) {}

    @GetMapping("/action-required")
    @PreAuthorize("@adminAuthorization.has('ACTION_REQUIRED_READ')")
    public AdminPage<Review> actions(@RequestParam(required = false) UUID accountId,
            @RequestParam(required = false) String issue, @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int pageSize, @RequestParam(defaultValue = "asc") String sortDirection) {
        return queries.reviews(false, accountId, issue, page, pageSize, sortDirection);
    }

    @GetMapping("/reconciliation")
    @PreAuthorize("@adminAuthorization.has('RECONCILIATION_READ')")
    public AdminPage<Review> reconciliation(@RequestParam(required = false) UUID accountId,
            @RequestParam(required = false) String issue, @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int pageSize, @RequestParam(defaultValue = "asc") String sortDirection) {
        return queries.reviews(true, accountId, issue, page, pageSize, sortDirection);
    }
}
