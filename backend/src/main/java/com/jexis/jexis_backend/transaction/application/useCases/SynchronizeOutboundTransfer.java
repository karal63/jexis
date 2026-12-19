package com.jexis.jexis_backend.transaction.application.useCases;

import com.jexis.jexis_backend.audit.application.TransferAudit;
import com.jexis.jexis_backend.stripe.application.useCases.GetStripeTransactionUseCase;
import com.jexis.jexis_backend.transaction.domain.entities.Transaction;
import com.jexis.jexis_backend.transaction.domain.enums.PaymentMethod;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionDirection;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionStatus;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionType;
import com.jexis.jexis_backend.transaction.infrastructure.TransactionRepository;
import com.jexis.jexis_backend.wallet.application.useCases.GetWalletByFAIdUseCase;
import com.jexis.jexis_backend.wallet.application.useCases.SyncBalanceUseCase;
import com.stripe.model.treasury.OutboundTransfer;
import jakarta.persistence.EntityManager;
import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class SynchronizeOutboundTransfer {
    private final EntityManager entityManager;
    private final TransactionRepository transactionRepository;
    private final GetStripeTransactionUseCase getStripeTransactionUseCase;
    private final GetWalletByFAIdUseCase getWalletByFAIdUseCase;
    private final SyncBalanceUseCase syncBalanceUseCase;
    private final TransferAudit audit;

    @Transactional
    public void synchronize(String accountId, OutboundTransfer transfer, TransactionStatus status) {
        // Serialize outbound events for this wallet, including its balance refresh.
        entityManager.createNativeQuery(
                        "SELECT pg_advisory_xact_lock(hashtext(?1))")
                .setParameter(1, transfer.getFinancialAccount())
                .getSingleResult();

        Optional<Transaction> existingTransaction = transactionRepository
                .findByStripeObjectId(transfer.getId());

        var wallet = existingTransaction.map(Transaction::getWallet)
                .orElseGet(() -> getWalletByFAIdUseCase.execute(transfer.getFinancialAccount()));
        if (!wallet.getAccount().getConnectAccountId().equals(accountId)
                || !wallet.getStripeFinancialAccountId().equals(transfer.getFinancialAccount())
                || existingTransaction.filter(t -> t.getType() != TransactionType.OUTBOUND_TRANSFER).isPresent()) {
            throw new IllegalStateException("Outbound transfer conflicts with the stored account or wallet");
        }

        // Refresh on updates too: cancellation and failure can release held funds.
        syncBalanceUseCase.execute(accountId, transfer.getFinancialAccount());

        if (existingTransaction.isPresent()) {
            var transaction = existingTransaction.get();
            var before = transaction.getStatus();
            // Replayed or late snapshots cannot replace an already confirmed outcome.
            if (status.getPriority() <= before.getPriority()) return;
            transaction.setStatus(status);
            audit.statusChanged(transaction, before);
        } else {
            com.stripe.model.treasury.Transaction treasuryTransaction = getStripeTransactionUseCase.execute(accountId, transfer.getTransaction());

            if (treasuryTransaction.getFinancialAccount() != null
                    && !transfer.getFinancialAccount().equals(treasuryTransaction.getFinancialAccount())) {
                throw new IllegalStateException("Wrong financial account for treasury transaction");
            }

            Transaction transaction = new Transaction(
                    wallet,
                    treasuryTransaction.getId(),
                    transfer.getId(),
                    TransactionType.OUTBOUND_TRANSFER,
                    // Preserve Stripe Treasury signed minor units (outgoing amounts are negative).
                    treasuryTransaction.getAmount(),
                    treasuryTransaction.getCurrency(),
                    status,
                    TransactionDirection.DEBIT
            );

            var destination = transfer.getDestinationPaymentMethodDetails();
            var bank = destination == null ? null : destination.getUsBankAccount();
            if (bank != null) {
                transaction.setBankName(bank.getBankName());
                transaction.setBankAccountLast4(bank.getLast4());
                transaction.setRoutingNumber(bank.getRoutingNumber());
                transaction.setPaymentMethod(switch (Objects.toString(bank.getNetwork(), "").toLowerCase(Locale.ROOT)) {
                    case "ach" -> PaymentMethod.ACH;
                    case "us_domestic_wire", "domestic_wire" -> PaymentMethod.DOMESTIC_WIRE;
                    default -> null;
                });
            }

            if (transfer.getExpectedArrivalDate() != null) {
                transaction.setExpectedArrivalDate(
                        LocalDateTime.ofInstant(
                                Instant.ofEpochSecond(transfer.getExpectedArrivalDate()),
                                ZoneOffset.UTC
                        )
                );
            }

            transactionRepository.save(transaction);
            audit.statusChanged(transaction, null);
        }
    }
}
