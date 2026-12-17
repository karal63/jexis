package com.jexis.jexis_backend.dispute.application.dto;

import com.jexis.jexis_backend.dispute.domain.entities.Dispute;
import com.jexis.jexis_backend.dispute.domain.entities.DisputeSubmission;
import com.jexis.jexis_backend.dispute.domain.enums.DisputeStatus;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.UUID;

public record DisputeSummary(UUID id, String status, DisputeReason reason, String amount, String currency,
                             String fundsStatus, String errorCode, Instant resolvedAt,
                             Instant reportedAt, LocalDateTime openedAt, Instant fundsChangedAt) {

    public static DisputeSummary from(Dispute dispute, DisputeSubmission submission, String currency) {
        if (dispute == null && submission == null) return null;
        String status = dispute == null ? null : dispute.getStatus().name();
        String error = null;
        if (submission != null && (dispute == null || dispute.getStatus() == DisputeStatus.NEEDS_RESPONSE
                || dispute.getStatus() == DisputeStatus.WARNING_NEEDS_RESPONSE)) {
            error = submission.getErrorCode();
            if (error != null) {
                status = "DISPUTE_REVIEW_REQUIRED".equals(error) ? "REVIEW_REQUIRED" : "SUBMISSION_FAILED";
            } else if (submission.getNextAttemptAt() != null && submission.isSubmitRequested()) {
                status = "SUBMISSION_PENDING";
            } else if (status == null) {
                status = "NEEDS_RESPONSE";
            }
        }
        var resolvedAt = dispute == null ? null : dispute.getResolvedAt();
        var fundsChangedAt = dispute == null ? null : dispute.getFundsEventCreated();
        return new DisputeSummary(dispute == null ? null : dispute.getId(), status,
                dispute == null ? DisputeReason.valueOf(submission.getReason()) : dispute.getReason(),
                dispute == null ? Long.toString(submission.getAmount()) : dispute.getAmount().toString(),
                dispute == null ? currency : dispute.getCurrency(), dispute == null ? null : dispute.getFundsStatus(),
                error, resolvedAt == null ? null : resolvedAt.toInstant(ZoneOffset.UTC),
                submission == null ? null : submission.getConfirmedAt(),
                dispute == null ? null : dispute.getCreatedAt(),
                fundsChangedAt == null ? null : Instant.ofEpochSecond(fundsChangedAt));
    }
}
