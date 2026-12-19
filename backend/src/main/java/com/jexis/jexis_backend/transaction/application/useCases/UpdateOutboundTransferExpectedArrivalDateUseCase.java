package com.jexis.jexis_backend.transaction.application.useCases;

import com.jexis.jexis_backend.audit.application.TransferAudit;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionType;
import com.jexis.jexis_backend.transaction.domain.exceptions.TransactionNotFoundException;
import com.jexis.jexis_backend.transaction.infrastructure.TransactionRepository;
import com.stripe.model.treasury.OutboundTransfer;
import jakarta.persistence.EntityManager;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class UpdateOutboundTransferExpectedArrivalDateUseCase {
    private final TransactionRepository repo;
    private final EntityManager em;
    private final TransferAudit audit;

    @Transactional
    public void execute(String accountId, OutboundTransfer transfer) {
        if (transfer.getExpectedArrivalDate() == null) return;
        em.createNativeQuery("SELECT pg_advisory_xact_lock(hashtext(?1))")
                .setParameter(1, transfer.getFinancialAccount()).getSingleResult();
        var transaction = repo.findByStripeObjectId(transfer.getId()).orElseThrow(TransactionNotFoundException::new);
        var wallet = transaction.getWallet();
        if (transaction.getType() != TransactionType.OUTBOUND_TRANSFER
                || !wallet.getAccount().getConnectAccountId().equals(accountId)
                || !wallet.getStripeFinancialAccountId().equals(transfer.getFinancialAccount())) {
            throw new IllegalStateException("Transfer does not belong to this wallet");
        }
        var before = transaction.expectedArrivalDay();
        var next = LocalDateTime.ofInstant(Instant.ofEpochSecond(transfer.getExpectedArrivalDate()), ZoneOffset.UTC);
        if (next.toLocalDate().equals(before)) return;
        transaction.setExpectedArrivalDate(next);
        audit.arrivalChanged(transaction, before);
    }
}
