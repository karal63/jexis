package com.jexis.jexis_backend.dispute.application.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.NotNull;

import java.util.UUID;

public record CreateDisputeDto(
        @NotNull()
        UUID accountId,

        @NotNull()
        UUID transactionId,

        @NotNull()
        @Positive
        Long amount,

        @NotNull()
        @Valid
        DisputeEvidenceDto disputeEvidence) {
}
