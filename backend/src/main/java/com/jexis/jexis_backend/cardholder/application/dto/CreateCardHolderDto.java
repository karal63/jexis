package com.jexis.jexis_backend.cardholder.application.dto;

import java.util.UUID;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record CreateCardHolderDto(
        @NotNull UUID accountId,
        @NotNull UUID userId,
        @NotBlank @Size(max = 255) String addressLine1,
        @NotBlank @Size(max = 255) String city,
        @NotBlank @Size(max = 255) String state,
        @NotBlank @Pattern(regexp = "[A-Za-z]{2}") String country,
        @NotBlank @Size(max = 255) String postalCode,
        @Size(max = 255) String addressLine2) {
}
