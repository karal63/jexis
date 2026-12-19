package com.jexis.jexis_backend.dispute.application.useCases;

import com.jexis.jexis_backend.audit.application.DisputeAudit;

import com.jexis.jexis_backend.dispute.application.dto.DisputeReason;
import com.jexis.jexis_backend.dispute.domain.entities.Dispute;
import com.jexis.jexis_backend.dispute.domain.enums.DisputeStatus;
import com.jexis.jexis_backend.dispute.domain.exceptions.DisputeRequestException;
import com.jexis.jexis_backend.dispute.infrastructure.DisputeRepository;
import com.jexis.jexis_backend.dispute.infrastructure.DisputeTransactionLock;
import com.jexis.jexis_backend.stripe.application.useCases.GetStripeDebitTransactionUseCase;
import com.jexis.jexis_backend.transaction.domain.entities.Transaction;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionType;
import com.jexis.jexis_backend.transaction.infrastructure.TransactionRepository;
import jakarta.transaction.Transactional;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.Objects;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class SynchronizeDisputeUseCase {
    private final DisputeAudit audit;
    private final DisputeRepository disputes;
    private final TransactionRepository transactions;
    private final DisputeTransactionLock lock;
    private final GetStripeDebitTransactionUseCase getDebit;

    public record WalletReference(String connectedAccount, String financialAccount) {}

    @Transactional
    public Optional<WalletReference> fromEvent(String account, com.stripe.model.issuing.Dispute stripe,
                                                Long eventCreated, String fundsStatus) {
        if (account == null) return Optional.empty();
        var transaction = findTransaction(account, stripe);
        if (transaction.isEmpty()) {
            if (stripe.getTransaction() != null || receivedDebit(stripe) != null) {
                throw new DisputeRequestException(503, "DISPUTE_PURCHASE_PENDING", "The card purchase has not synchronized");
            }
            return Optional.empty();
        }
        var purchase = transaction.get();
        if (!account.equals(purchase.getWallet().getAccount().getConnectAccountId())
                || purchase.getType() != TransactionType.CARD_TRANSACTION) {
            return Optional.empty();
        }
        lock.acquire(purchase.getId());
        var dispute = synchronize(purchase, stripe);
        if (fundsStatus != null && eventCreated != null) {
            Long previous = dispute.getFundsEventCreated();
            if (previous == null || eventCreated > previous
                    || (eventCreated.equals(previous) && "RESCINDED".equals(fundsStatus))) {
                var oldFunds = dispute.getFundsStatus();
                dispute.setFundsStatus(fundsStatus);
                audit.updated(dispute, dispute.getStatus(), dispute.getAmount(), oldFunds);
                dispute.setFundsEventCreated(eventCreated);
            }
        }
        return Optional.of(new WalletReference(account, purchase.getWallet().getStripeFinancialAccountId()));
    }

    private Optional<Transaction> findTransaction(String account, com.stripe.model.issuing.Dispute stripe) {
        if (stripe.getTransaction() != null) return transactions.findByStripeObjectId(stripe.getTransaction());
        return disputes.findByStripeDisputeId(stripe.getId()).map(Dispute::getTransaction)
                .or(() -> {
                    String receivedDebit = receivedDebit(stripe);
                    if (receivedDebit == null) return Optional.empty();
                    var debit = getDebit.execute(account, receivedDebit);
                    return transactions.findFirstByStripeTransactionIdAndWalletAccountConnectAccountIdAndType(
                            debit.getTransaction(), account, TransactionType.CARD_TRANSACTION);
                });
    }

    private static String receivedDebit(com.stripe.model.issuing.Dispute stripe) {
        return stripe.getTreasury() == null ? null : stripe.getTreasury().getReceivedDebit();
    }

    // The caller holds the lock for this purchase.
    public Dispute synchronize(Transaction purchase, com.stripe.model.issuing.Dispute stripe) {
        var existing = disputes.findByTransactionId(purchase.getId());
        if (existing.isPresent() && !Objects.equals(existing.get().getStripeDisputeId(), stripe.getId())) {
            throw new DisputeRequestException(409, "DISPUTE_REVIEW_REQUIRED", "More than one dispute references the purchase");
        }
        var status = DisputeStatus.fromStripeStatus(stripe.getStatus());
        var reason = reason(stripe);
        if (existing.isEmpty()) {
            var dispute = new Dispute(stripe.getId(), purchase, purchase.getWallet(), stripe.getAmount(),
                    stripe.getCurrency(), status, reason);
            if (status.isTerminal()) dispute.setResolvedAt(LocalDateTime.now(ZoneOffset.UTC));
            disputes.save(dispute);
            audit.updated(dispute, null, null, null);
            return dispute;
        }
        var dispute = existing.get();
        var current = dispute.getStatus();
        if (current.isTerminal() || status.getPriority() < current.getPriority()) return dispute;
        var previousAmount = dispute.getAmount();
        dispute.setAmount(stripe.getAmount());
        dispute.setCurrency(stripe.getCurrency());
        if (reason != null) dispute.setReason(reason);
        dispute.setStatus(status);
        audit.updated(dispute, current, previousAmount, dispute.getFundsStatus());
        if (status.isTerminal()) dispute.setResolvedAt(LocalDateTime.now(ZoneOffset.UTC));
        return dispute;
    }

    static DisputeReason reason(com.stripe.model.issuing.Dispute dispute) {
        String reason = dispute.getEvidence() == null ? null : dispute.getEvidence().getReason();
        if (reason == null) return null;
        try {
            return DisputeReason.valueOf(reason);
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }
}
