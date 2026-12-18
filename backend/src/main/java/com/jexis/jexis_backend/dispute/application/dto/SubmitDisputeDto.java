package com.jexis.jexis_backend.dispute.application.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

public record SubmitDisputeDto(
        @NotNull @Pattern(regexp = "[1-9][0-9]{0,18}") String amount,
        @NotNull @Valid DisputeEvidenceDto disputeEvidence,
        boolean confirmedUnauthorized) {}
