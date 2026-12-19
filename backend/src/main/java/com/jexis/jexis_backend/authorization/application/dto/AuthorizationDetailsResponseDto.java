package com.jexis.jexis_backend.authorization.application.dto;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import java.util.List;
import java.util.UUID;

public record AuthorizationDetailsResponseDto(
        @JsonUnwrapped AuthorizationResponseDto authorization,
        String declineReason,
        boolean canFreezeCard,
        boolean cardDeleted,
        boolean walletDeleted,
        List<UUID> transactionIds) {
}
