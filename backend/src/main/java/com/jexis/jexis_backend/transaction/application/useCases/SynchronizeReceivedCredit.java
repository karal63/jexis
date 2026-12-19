package com.jexis.jexis_backend.transaction.application.useCases;

import com.jexis.jexis_backend.audit.application.TransferAudit;
import com.jexis.jexis_backend.transaction.domain.entities.Transaction;
import com.jexis.jexis_backend.transaction.domain.enums.PaymentMethod;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionDirection;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionStatus;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionType;
import com.jexis.jexis_backend.transaction.infrastructure.TransactionRepository;
import com.jexis.jexis_backend.wallet.application.useCases.GetWalletByFAIdUseCase;
import com.jexis.jexis_backend.wallet.application.useCases.SyncBalanceUseCase;
import com.jexis.jexis_backend.wallet.domain.WalletCurrency;
import com.jexis.jexis_backend.wallet.domain.entities.Wallet;
import com.stripe.StripeClient;
import com.stripe.exception.StripeException;
import com.stripe.model.treasury.ReceivedCredit;
import com.stripe.net.RequestOptions;
import jakarta.persistence.EntityManager;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

@Service
@RequiredArgsConstructor
public class SynchronizeReceivedCredit {
    private final EntityManager entityManager;
    private final TransactionRepository transactions;
    private final GetWalletByFAIdUseCase wallets;
    private final SyncBalanceUseCase balances;
    private final StripeClient stripe;
    private final TransferAudit audit;

    @Transactional
    public void synchronize(String accountId, ReceivedCredit credit) {
        // Card refunds and internal Stripe flows are not bank deposits.
        if (method(credit) == null) return;
        String financialId = credit.getFinancialAccount();
        if (!StringUtils.hasText(accountId) || !StringUtils.hasText(financialId) || !StringUtils.hasText(credit.getId())) {
            throw new IllegalArgumentException("Missing received credit identifiers");
        }

        // Share the outbound transfer lock through the balance refresh and database commit.
        entityManager.createNativeQuery("SELECT pg_advisory_xact_lock(hashtext(?1))")
                .setParameter(1, financialId).getSingleResult();
        Wallet wallet = wallets.execute(financialId);
        if (!accountId.equals(wallet.getAccount().getConnectAccountId())) {
            throw new IllegalStateException("Received credit belongs to a different connected account");
        }
        validate(credit, wallet);
        Transaction transaction = transactions.findByStripeObjectId(credit.getId()).orElse(null);
        var before = transaction == null ? null : transaction.getStatus();
        if (transaction != null) {
            if (!wallet.getId().equals(transaction.getWallet().getId())
                    || transaction.getType() != TransactionType.INBOUND_TRANSFER
                    || transaction.getDirection() != TransactionDirection.CREDIT
                    || !transaction.getAmount().equals(credit.getAmount())
                    || !transaction.getCurrency().equalsIgnoreCase(credit.getCurrency())) {
                throw new IllegalStateException("Received credit conflicts with the stored transaction");
            }
            if (transaction.getStatus() == status(credit)) return;
            // Events can arrive out of order. Resolve conflicting snapshots against Stripe.
            credit = retrieveCurrent(accountId, credit);
            validate(credit, wallet);
            if (transaction.getStatus() == status(credit)) return;
            transaction.setStatus(status(credit));
            transaction.setStripeTransactionId(credit.getTransaction());
        } else {
            transaction = new Transaction(wallet, credit.getTransaction(), credit.getId(),
                    TransactionType.INBOUND_TRANSFER, credit.getAmount(), credit.getCurrency(),
                    status(credit), TransactionDirection.CREDIT);
            if (credit.getCreated() != null) {
                var created = LocalDateTime.ofInstant(Instant.ofEpochSecond(credit.getCreated()), ZoneOffset.UTC);
                transaction.setStripeCreatedAt(created);
                transaction.setCreatedAt(created);
            }
        }
        transaction.setPaymentMethod(method(credit));
        var details = credit.getInitiatingPaymentMethodDetails();
        var bank = details == null ? null : details.getUsBankAccount();
        if (bank != null) {
            transaction.setBankName(bank.getBankName());
            transaction.setBankAccountLast4(bank.getLast4());
        }
        transactions.save(transaction);
        audit.statusChanged(transaction, before);
        balances.execute(accountId, financialId);
    }

    private ReceivedCredit retrieveCurrent(String accountId, ReceivedCredit snapshot) {
        try {
            var options = RequestOptions.builder().setStripeAccount(accountId).build();
            var current = stripe.v1().treasury().receivedCredits().retrieve(snapshot.getId(), options);
            if (!snapshot.getId().equals(current.getId()) || !snapshot.getFinancialAccount().equals(current.getFinancialAccount())
                    || !snapshot.getAmount().equals(current.getAmount()) || method(snapshot) != method(current)) {
                throw new IllegalStateException("Mismatched received credit");
            }
            return current;
        } catch (StripeException ex) {
            throw new IllegalStateException("Could not reconcile received credit", ex);
        }
    }

    private static void validate(ReceivedCredit credit, Wallet wallet) {
        WalletCurrency.requireMatch(wallet.getCurrency(), credit.getCurrency());
        if (credit.getAmount() == null || credit.getAmount() <= 0) {
            throw new IllegalArgumentException("Invalid received credit amount");
        }
    }

    private static TransactionStatus status(ReceivedCredit credit) {
        if ("succeeded".equals(credit.getStatus())) return TransactionStatus.COMPLETED;
        if ("failed".equals(credit.getStatus())) return TransactionStatus.FAILED;
        throw new IllegalArgumentException("Unknown received credit status");
    }

    private static PaymentMethod method(ReceivedCredit credit) {
        if ("ach".equals(credit.getNetwork())) return PaymentMethod.ACH;
        if ("us_domestic_wire".equals(credit.getNetwork())) return PaymentMethod.DOMESTIC_WIRE;
        return null;
    }
}
