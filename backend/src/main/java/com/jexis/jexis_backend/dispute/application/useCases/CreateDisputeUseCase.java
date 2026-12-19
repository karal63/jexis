package com.jexis.jexis_backend.dispute.application.useCases;

import com.jexis.jexis_backend.audit.application.DisputeAudit;

import com.jexis.jexis_backend.dispute.application.dto.CreateDisputeDto;
import com.jexis.jexis_backend.dispute.application.dto.DisputeEvidenceDto;
import com.jexis.jexis_backend.dispute.application.dto.DisputeReason;
import com.jexis.jexis_backend.dispute.application.dto.DisputeSummary;
import com.jexis.jexis_backend.dispute.application.dto.SubmitDisputeDto;
import com.jexis.jexis_backend.dispute.domain.entities.DisputeSubmission;
import com.jexis.jexis_backend.dispute.domain.enums.DisputeStatus;
import com.jexis.jexis_backend.dispute.domain.exceptions.DisputeRequestException;
import com.jexis.jexis_backend.dispute.infrastructure.DisputeRepository;
import com.jexis.jexis_backend.dispute.infrastructure.DisputeSubmissionRepository;
import com.jexis.jexis_backend.dispute.infrastructure.DisputeTransactionLock;
import com.jexis.jexis_backend.stripe.application.useCases.createStripeDispute.StripeIssuingDisputes;
import com.jexis.jexis_backend.transaction.application.useCases.GetTransactionUseCase;
import com.jexis.jexis_backend.transaction.domain.entities.Transaction;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionDirection;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionStatus;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionType;
import com.stripe.exception.StripeException;
import java.time.Instant;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

@Service
@RequiredArgsConstructor
public class CreateDisputeUseCase {
    private final DisputeAudit audit;
    private final GetTransactionUseCase getTransaction;
    private final DisputeRepository disputes;
    private final DisputeSubmissionRepository submissions;
    private final DisputeTransactionLock lock;
    private final StripeIssuingDisputes stripe;
    private final ObjectMapper json;

    public record Quote(String amount, String currency) {}

    public Quote quote(UUID accountId, UUID transactionId) {
        var transaction = getTransaction.execute(accountId, transactionId);
        validatePurchase(transaction);
        try {
            var capture = stripe.capture(connectedAccount(transaction), transaction.getStripeObjectId(),
                    transaction.getCard().getStripeCardId());
            return new Quote(Long.toString(capture.outstanding()), capture.currency());
        } catch (StripeException ex) {
            throw new DisputeRequestException(502, "DISPUTE_QUOTE_UNAVAILABLE", "Could not verify the purchase with Stripe");
        }
    }

    @Transactional
    public DisputeSummary submit(UUID accountId, UUID transactionId, UUID filer, SubmitDisputeDto body) {
        if (body.disputeEvidence().reason() == DisputeReason.fraudulent && !body.confirmedUnauthorized()) {
            throw new DisputeRequestException(400, "DISPUTE_CONFIRMATION_REQUIRED",
                    "Confirm the cardholder did not participate in this purchase");
        }
        long amount;
        try {
            amount = Long.parseLong(body.amount());
        } catch (NumberFormatException ex) {
            throw new DisputeRequestException(400, "DISPUTE_INVALID_AMOUNT", "Invalid dispute amount");
        }
        return prepare(getTransaction.execute(accountId, transactionId), filer, amount, body.disputeEvidence(), true);
    }

    @Transactional
    public void draft(UUID filer, CreateDisputeDto body) {
        prepare(getTransaction.execute(body.accountId(), body.transactionId()), filer, body.amount(),
                body.disputeEvidence(), false);
    }

    @Transactional(readOnly = true)
    public DisputeSummary summary(Transaction transaction) {
        return DisputeSummary.from(disputes.findByTransactionId(transaction.getId()).orElse(null),
                submissions.findById(transaction.getId()).orElse(null), transaction.getCurrency());
    }

    private DisputeSummary prepare(Transaction transaction, UUID filer, long amount, DisputeEvidenceDto evidence,
                                   boolean submit) {
        validatePurchase(transaction);
        if (amount <= 0) throw new DisputeRequestException(400, "DISPUTE_INVALID_AMOUNT", "Use a positive dispute amount");
        if (!evidence.hasMatchingEvidence()) {
            throw new DisputeRequestException(400, "DISPUTE_INVALID_EVIDENCE", "Provide evidence matching the dispute reason");
        }

        UUID id = transaction.getId();
        lock.acquire(id);
        var dispute = disputes.findByTransactionId(id).orElse(null);
        var command = submissions.findById(id).orElse(null);
        if (dispute != null && (!submit || dispute.getStatus().getPriority() >= DisputeStatus.UNDER_REVIEW.getPriority())) {
            return DisputeSummary.from(dispute, command, transaction.getCurrency());
        }
        if (dispute != null && (dispute.getReason() != evidence.reason() || dispute.getAmount() != amount)) {
            throw new DisputeRequestException(409, "DISPUTE_REVIEW_REQUIRED", "Review the existing Stripe dispute before submitting");
        }
        String payload = json.writeValueAsString(evidence);
        if (command != null && command.getNextAttemptAt() != null) {
            if (command.getAmount() != amount || !command.getReason().equals(evidence.reason().name())
                    || !payload.equals(command.getEvidence())) {
                throw new DisputeRequestException(409, "DISPUTE_ALREADY_PENDING", "A different request is already being processed");
            }
            if (submit && !command.isSubmitRequested()) {
                command.setSubmitRequested(true);
                command.setFiledBy(filer);
                command.setConfirmedAt(Instant.now());
                audit.requested(transaction, amount, true);
            }
            return DisputeSummary.from(dispute, command, transaction.getCurrency());
        }
        if (command != null && "DISPUTE_REVIEW_REQUIRED".equals(command.getErrorCode())) {
            return DisputeSummary.from(dispute, command, transaction.getCurrency());
        }
        var pending = command == null ? new DisputeSubmission(id) : command;
        if (command != null) pending.setOperationId(UUID.randomUUID());
        Instant now = Instant.now();
        pending.setAmount(amount);
        pending.setReason(evidence.reason().name());
        pending.setEvidence(payload);
        pending.setFiledBy(filer);
        pending.setConfirmedAt(submit ? now : null);
        pending.setSubmitRequested(submit);
        pending.setFirstAttemptAt(now);
        pending.setNextAttemptAt(now);
        pending.setErrorCode(null);
        submissions.save(pending);
        audit.requested(transaction, amount, submit);
        return DisputeSummary.from(dispute, pending, transaction.getCurrency());
    }

    static String connectedAccount(Transaction purchase) {
        return purchase.getWallet().getAccount().getConnectAccountId();
    }

    static void validatePurchase(Transaction transaction) {
        if (transaction.getType() != TransactionType.CARD_TRANSACTION
                || transaction.getStatus() != TransactionStatus.COMPLETED
                || transaction.getDirection() != TransactionDirection.DEBIT
                || transaction.getCard() == null || transaction.getStripeObjectId() == null
                || connectedAccount(transaction) == null
                || !transaction.getWallet().getAccount().getId().equals(
                        transaction.getCard().getCardHolder().getAccount().getId())) {
            throw new DisputeRequestException(422, "DISPUTE_NOT_CAPTURED", "Only captured card purchases can be disputed");
        }
    }
}
