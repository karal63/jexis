package com.jexis.jexis_backend.authorization.application.dto;

import com.jexis.jexis_backend.authorization.domain.enums.AuthorizationStatus;
import java.time.LocalDateTime;

public record CreateAuthorizationDto(
        String walletId,
        String stripeAuthorizationId,
        String cardId,
        Boolean approved,
        Long amount,
        String currency,
        AuthorizationStatus status,
        LocalDateTime stripeCreatedAt,
        String merchantName,
        String merchantCategory,
        String merchantCity,
        String merchantCountry,
        String declineReason
) {
}
