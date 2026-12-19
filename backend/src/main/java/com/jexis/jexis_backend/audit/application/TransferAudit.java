package com.jexis.jexis_backend.audit.application;

import com.jexis.jexis_backend.audit.domain.AuditLog.Change;
import com.jexis.jexis_backend.audit.infrastructure.AuditLogRepository;
import com.jexis.jexis_backend.externalAccount.domain.entities.ExternalAccount;
import com.jexis.jexis_backend.transaction.domain.entities.Transaction;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionStatus;
import com.jexis.jexis_backend.wallet.domain.entities.OutboundTransferCommand;
import com.jexis.jexis_backend.wallet.domain.entities.Wallet;
import java.time.LocalDate;
import java.util.Map;
import java.util.Objects;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import static com.jexis.jexis_backend.audit.domain.AuditAction.*;
import static com.jexis.jexis_backend.audit.domain.AuditLog.ResourceType.*;

@Service
@RequiredArgsConstructor
public class TransferAudit {
    private final RecordAuditLogUseCase writer;
    private final AuditLogRepository logs;

    public void bank(ExternalAccount bank, boolean linked) {
        String suffix = bank.getLast4().matches("[0-9]{4}") ? " •• " + bank.getLast4() : "";
        String name = bank.getBankName().isBlank() ? "Bank" : bank.getBankName();
        writer.stripe(bank.getAccount().getId(), linked ? BANK_ACCOUNT_LINKED : BANK_ACCOUNT_REMOVED,
                BANK_ACCOUNT, bank.getId(), name + suffix,
                Map.of("status", linked ? new Change(null, "LINKED") : new Change("LINKED", "REMOVED")),
                Map.of("currency", bank.getCurrency()));
    }

    public void requested(Wallet wallet, OutboundTransferCommand command) {
        writer.user(wallet.getAccount().getId(), TRANSFER_REQUESTED, TRANSFER, command.getId(), wallet.getName(),
                Map.of("status", new Change(null, "REQUESTED")), requestDetails(command));
    }

    // The caller holds the same account lock used to create the command.
    public void rejected(Wallet wallet, OutboundTransferCommand command) {
        var accountId = wallet.getAccount().getId();
        if (logs.existsByAccountIdAndResourceTypeAndResourceIdAndAction(accountId, TRANSFER,
                command.getId(), TRANSFER_REJECTED)) return;
        writer.stripe(accountId, TRANSFER_REJECTED, TRANSFER, command.getId(), wallet.getName(),
                Map.of("status", new Change("REQUESTED", "REJECTED")), requestDetails(command));
    }

    private Map<String, String> requestDetails(OutboundTransferCommand command) {
        return Map.of("amount", command.getAmount().toString(), "currency", command.getCurrency(),
                "direction", "DEBIT", "bankAccountId", command.getExternalAccountId().toString());
    }

    public void cancelRequested(Transaction transaction) {
        var wallet = transaction.getWallet();
        if (logs.existsByAccountIdAndResourceTypeAndResourceIdAndAction(wallet.getAccount().getId(),
                TRANSFER, transaction.getId(), TRANSFER_CANCEL_REQUESTED)) return;
        writer.user(wallet.getAccount().getId(), TRANSFER_CANCEL_REQUESTED, TRANSFER, transaction.getId(),
                wallet.getName(), Map.of("cancellation", new Change(null, "REQUESTED")), details(transaction));
    }

    public void statusChanged(Transaction transaction, TransactionStatus before) {
        var wallet = transaction.getWallet();
        var action = switch (transaction.getStatus()) {
            case PROCESSING -> TRANSFER_PROCESSING;
            case COMPLETED -> TRANSFER_COMPLETED;
            case FAILED -> TRANSFER_FAILED;
            case RETURNED -> TRANSFER_RETURNED;
            case CANCELED -> TRANSFER_CANCELED;
        };
        writer.stripe(wallet.getAccount().getId(), action, TRANSFER, transaction.getId(), wallet.getName(),
                Map.of("status", new Change(before == null ? null : before.name(), transaction.getStatus().name())),
                details(transaction));
    }

    public void arrivalChanged(Transaction transaction, LocalDate before) {
        var wallet = transaction.getWallet();
        writer.stripe(wallet.getAccount().getId(), TRANSFER_ARRIVAL_CHANGED, TRANSFER, transaction.getId(),
                wallet.getName(), Map.of("arrival", new Change(Objects.toString(before, null),
                        transaction.expectedArrivalDay().toString())), details(transaction));
    }

    private Map<String, String> details(Transaction transaction) {
        return Map.of("amount", transaction.getAmount().toString(), "currency", transaction.getCurrency(),
                "direction", transaction.getDirection().name());
    }
}
