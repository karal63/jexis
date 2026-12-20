package com.jexis.jexis_backend.wallet.application.useCases;

import com.jexis.jexis_backend.audit.application.TransferAudit;
import com.jexis.jexis_backend.stripe.application.useCases.StripeCancelOutboundTransferUseCase;
import com.jexis.jexis_backend.transaction.application.useCases.GetTransactionUseCase;
import com.jexis.jexis_backend.transaction.domain.entities.Transaction;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionStatus;
import com.jexis.jexis_backend.transaction.domain.exceptions.WrongTransactionStatusException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.UUID;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionType;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class CancelOutboundTransferUseCase {
    private final GetTransactionUseCase getTransactionUseCase;
    private final StripeCancelOutboundTransferUseCase stripeCancelOutboundTransferUseCase;
    private final TransferAudit audit;

    private final EntityManager em;

    @Transactional
    public void execute(UUID transactionId) {
        Transaction transaction = getTransactionUseCase.execute(transactionId);

        em.refresh(transaction, LockModeType.PESSIMISTIC_WRITE);
        if (transaction.getType() != TransactionType.OUTBOUND_TRANSFER
                || transaction.getStatus() != TransactionStatus.PROCESSING) {
            throw new WrongTransactionStatusException(transaction.getStatus());
        }

        String stripeAccountId = transaction.getWallet().getAccount().getConnectAccountId();
        stripeCancelOutboundTransferUseCase.execute(stripeAccountId, transaction.getStripeObjectId());
        audit.cancelRequested(transaction);
    }
}
