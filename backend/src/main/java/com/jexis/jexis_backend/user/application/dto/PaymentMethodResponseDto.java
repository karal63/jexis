package com.jexis.jexis_backend.user.application.dto;

import java.time.Instant;

public record PaymentMethodResponseDto(
    String id,
    String type,
    String brand,
    String last4,
    String expMonth,
    String expYear,
    String walletType,
    Instant createdAt
) {
}
