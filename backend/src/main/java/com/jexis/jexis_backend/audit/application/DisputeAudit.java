package com.jexis.jexis_backend.audit.application;

import com.jexis.jexis_backend.audit.domain.AuditLog.Change;
import com.jexis.jexis_backend.dispute.domain.entities.Dispute;
import com.jexis.jexis_backend.dispute.domain.enums.DisputeStatus;
import com.jexis.jexis_backend.transaction.domain.entities.Transaction;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import static com.jexis.jexis_backend.audit.domain.AuditAction.*;
import static com.jexis.jexis_backend.audit.domain.AuditLog.ResourceType.DISPUTE;

@Service
@RequiredArgsConstructor
public class DisputeAudit {
    private final RecordAuditLogUseCase writer;

    // Use the purchase ID throughout. A draft can be requested before a dispute exists.
    public void requested(Transaction purchase, long amount, boolean submit) {
        var wallet = purchase.getWallet();
        writer.user(wallet.getAccount().getId(), submit ? DISPUTE_SUBMISSION_REQUESTED : DISPUTE_DRAFT_REQUESTED,
                DISPUTE, purchase.getId(), wallet.getName(), Map.of("status", new Change(null, "REQUESTED")),
                Map.of("amount", Long.toString(amount), "currency", purchase.getCurrency()));
    }

    public void updated(Dispute d, DisputeStatus status, Long amount, String funds) {
        var changes = new LinkedHashMap<String, Change>();
        if (status != d.getStatus()) {
            changes.put("status", new Change(status == null ? null : status.name(), d.getStatus().name()));
        }
        if (amount != null && !amount.equals(d.getAmount())) {
            changes.put("amount", new Change(amount.toString(), d.getAmount().toString()));
        }
        if (!Objects.equals(funds, d.getFundsStatus())) {
            changes.put("fundsStatus", new Change(funds, d.getFundsStatus()));
        }
        if (!changes.isEmpty()) writer.stripe(d.getWallet().getAccount().getId(), DISPUTE_UPDATED,
                DISPUTE, d.getTransaction().getId(), d.getWallet().getName(), changes,
                Map.of("amount", d.getAmount().toString(), "currency", d.getCurrency()));
    }
}
