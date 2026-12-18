package com.jexis.jexis_backend.dispute.application.useCases;

import com.jexis.jexis_backend.dispute.application.dto.CreateDisputeDto;
import com.jexis.jexis_backend.dispute.application.dto.DisputeEvidenceDto;
import com.jexis.jexis_backend.dispute.application.dto.DisputeReason;
import com.jexis.jexis_backend.dispute.domain.entities.DisputeSubmission;
import com.jexis.jexis_backend.dispute.domain.enums.DisputeStatus;
import com.jexis.jexis_backend.dispute.domain.exceptions.DisputeRequestException;
import com.jexis.jexis_backend.dispute.infrastructure.DisputeRepository;
import com.jexis.jexis_backend.dispute.infrastructure.DisputeSubmissionRepository;
import com.jexis.jexis_backend.dispute.infrastructure.DisputeTransactionLock;
import com.jexis.jexis_backend.stripe.application.useCases.createStripeDispute.StripeIssuingDisputes;
import com.jexis.jexis_backend.transaction.application.useCases.GetTransactionUseCase;
import com.stripe.exception.StripeException;
import com.stripe.model.issuing.Dispute;
import java.time.Duration;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

@Service
@RequiredArgsConstructor
@Slf4j
public class ProcessDisputeSubmission {
    private static final Duration SAFE_RETRY_WINDOW = Duration.ofHours(23);
    private static final Duration RETRY_DELAY = Duration.ofSeconds(30);
    private static final String REVIEW = "DISPUTE_REVIEW_REQUIRED";

    private final GetTransactionUseCase transactions;
    private final DisputeSubmissionRepository submissions;
    private final DisputeRepository disputes;
    private final DisputeTransactionLock lock;
    private final SynchronizeDisputeUseCase synchronize;
    private final StripeIssuingDisputes stripe;
    private final ObjectMapper json;

    @Transactional
    public void process(UUID transactionId) {
        lock.acquire(transactionId);
        var command = submissions.findById(transactionId).orElse(null);
        if (command == null || command.getErrorCode() != null || command.getNextAttemptAt() == null
                || command.getNextAttemptAt().isAfter(Instant.now())) return;

        var purchase = transactions.execute(transactionId);
        boolean reconciliationOnly = !command.getFirstAttemptAt().plus(SAFE_RETRY_WINDOW).isAfter(Instant.now());
        var local = disputes.findByTransactionId(transactionId).orElse(null);
        if (local != null && local.getStatus().getPriority() >= DisputeStatus.UNDER_REVIEW.getPriority()) {
            finish(command);
            return;
        }

        try {
            CreateDisputeUseCase.validatePurchase(purchase);
            String account = CreateDisputeUseCase.connectedAccount(purchase);
            var capture = stripe.capture(account, purchase.getStripeObjectId(), purchase.getCard().getStripeCardId());
            Dispute found;
            if (local == null) {
                var candidates = stripe.find(account, capture);
                if (candidates.size() > 1) {
                    fail(command, REVIEW);
                    return;
                }
                found = candidates.isEmpty() ? null : candidates.get(0);
            } else {
                found = stripe.retrieve(account, local.getStripeDisputeId());
                if (!StripeIssuingDisputes.matches(found, capture)) {
                    fail(command, REVIEW);
                    return;
                }
            }

            if (found != null && !"unsubmitted".equals(found.getStatus())) {
                synchronize.synchronize(purchase, found);
                finish(command);
                return;
            }
            if (found != null && (!Objects.equals(found.getAmount(), command.getAmount())
                    || !Objects.equals(SynchronizeDisputeUseCase.reason(found),
                            DisputeReason.valueOf(command.getReason()))
                    || !capture.currency().equalsIgnoreCase(found.getCurrency()))) {
                synchronize.synchronize(purchase, found);
                fail(command, REVIEW);
                return;
            }
            if (reconciliationOnly) {
                if (found != null) synchronize.synchronize(purchase, found);
                if (found != null && !command.isSubmitRequested()) finish(command);
                else fail(command, REVIEW);
                return;
            }
            if (command.getAmount() > capture.outstanding()) {
                fail(command, "DISPUTE_INVALID_AMOUNT");
                return;
            }

            var evidence = json.readValue(command.getEvidence(), DisputeEvidenceDto.class);
            var body = new CreateDisputeDto(purchase.getWallet().getAccount().getId(), transactionId,
                    command.getAmount(), evidence);
            String operation = command.getOperationId().toString();
            if (found == null) {
                found = stripe.create(account, capture, body, operation);
            } else if (command.isSubmitRequested() && local != null) {
                found = stripe.submit(account, found, body, operation);
                synchronize.synchronize(purchase, found);
                if ("unsubmitted".equals(found.getStatus())) {
                    command.setNextAttemptAt(Instant.now().plus(RETRY_DELAY));
                } else {
                    finish(command);
                }
                return;
            }
            synchronize.synchronize(purchase, found);
            if (command.isSubmitRequested() && "unsubmitted".equals(found.getStatus())) {
                // Commit the provider ID before making the submit call in another transaction.
                command.setNextAttemptAt(Instant.now());
            } else {
                finish(command);
            }
        } catch (StripeException ex) {
            Integer status = ex.getStatusCode();
            if (reconciliationOnly) {
                fail(command, REVIEW);
            } else if (status != null && (status == 400 || status == 402 || status == 422)) {
                fail(command, "DISPUTE_STRIPE_REJECTED");
            } else if (status != null && status == 404 && local != null) {
                fail(command, REVIEW);
            } else {
                command.setNextAttemptAt(Instant.now().plus(RETRY_DELAY));
            }
            log.warn("Stripe dispute operation for transaction {} returned status {}, code {}, request {}",
                    transactionId, status, ex.getCode(), ex.getRequestId());
        } catch (DisputeRequestException ex) {
            fail(command, ex.getCode());
        }
    }

    private void fail(DisputeSubmission command, String code) {
        command.setErrorCode(code);
        command.setNextAttemptAt(null);
        command.setEvidence(null);
        log.warn("Dispute request for transaction {} requires attention ({})", command.getTransactionId(), code);
    }

    private static void finish(DisputeSubmission command) {
        command.setNextAttemptAt(null);
        command.setErrorCode(null);
        command.setEvidence(null);
    }
}
