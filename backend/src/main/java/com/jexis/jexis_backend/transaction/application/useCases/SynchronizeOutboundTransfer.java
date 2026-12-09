package com.jexis.jexis_backend.transaction.application.useCases;

import com.jexis.jexis_backend.stripe.application.useCases.GetStripeTransactionUseCase;
import com.jexis.jexis_backend.transaction.domain.entities.Transaction;
import com.jexis.jexis_backend.transaction.domain.enums.PaymentMethod;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionDirection;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionStatus;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionType;
import com.jexis.jexis_backend.transaction.infrastructure.TransactionRepository;
import com.jexis.jexis_backend.wallet.application.useCases.GetWalletByFAIdUseCase;
import com.jexis.jexis_backend.wallet.application.useCases.SyncBalanceUseCase;
import com.jexis.jexis_backend.wallet.domain.entities.Wallet;
import com.stripe.model.treasury.OutboundTransfer;
import jakarta.persistence.EntityManager;
import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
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

    @Transactional
    public void synchronize(String accountId, OutboundTransfer transfer, TransactionStatus status) {
        // Serialize outbound events for this wallet, including its balance refresh.
        entityManager.createNativeQuery(
                        "SELECT pg_advisory_xact_lock(hashtext(?1))")
                .setParameter(1, transfer.getFinancialAccount())
                .getSingleResult();

        // 2. Find existing transaction or create new one
        Optional<Transaction> existingTransaction = transactionRepository
                .findByStripeObjectId(transfer.getId());

        // Refresh on updates too: cancellation and failure can release held funds.
        syncBalanceUseCase.execute(accountId, transfer.getFinancialAccount());

        if (existingTransaction.isPresent()) {
            updateStatus(existingTransaction.get(), status);
            transactionRepository.save(existingTransaction.get());
        } else {
            com.stripe.model.treasury.Transaction treasuryTransaction = getStripeTransactionUseCase.execute(accountId, transfer.getTransaction());

            Wallet wallet = getWalletByFAIdUseCase.execute(transfer.getFinancialAccount());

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
                                ZoneId.systemDefault()
                        )
                );
            }

            transactionRepository.save(transaction);
        }
    }

    private void updateStatus(Transaction transaction, TransactionStatus incomingStatus) {

        TransactionStatus currentStatus = transaction.getStatus();

        if (currentStatus == null ||
                incomingStatus.getPriority() >= currentStatus.getPriority()) {

            transaction.setStatus(incomingStatus);
        }
    }
}
