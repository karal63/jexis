package com.jexis.jexis_backend.subscription.application.dto;

import jakarta.validation.constraints.NotBlank;

public record SetSubscriptionPaymentMethodDto(
        @NotBlank String paymentMethodId
) {
}
