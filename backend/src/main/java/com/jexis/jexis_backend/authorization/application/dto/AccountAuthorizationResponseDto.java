package com.jexis.jexis_backend.authorization.application.dto;

import com.jexis.jexis_backend.authorization.domain.entities.Authorization;
import com.jexis.jexis_backend.authorization.domain.enums.AuthorizationStatus;
import java.time.LocalDateTime;
import java.util.UUID;

public record AccountAuthorizationResponseDto(
        UUID id,
        String cardholderName,
        String cardLast4,
        Boolean approved,
        String amount,
        String currency,
        AuthorizationStatus status,
        String merchantName,
        String merchantCategory,
        String merchantCity,
        String merchantCountry,
        String declineReason,
        LocalDateTime createdAt) {

    public static AccountAuthorizationResponseDto from(Authorization authorization) {
        var card = authorization.getCard();
        return new AccountAuthorizationResponseDto(
                authorization.getId(), card.getCardHolder().getName(), card.getLast4(),
                authorization.getApproved(), authorization.getAmount().toString(), authorization.getCurrency(),
                authorization.getStatus(), authorization.getMerchantName(), authorization.getMerchantCategory(),
                authorization.getMerchantCity(), authorization.getMerchantCountry(),
                authorization.getDeclineReason(), authorization.getCreatedAt());
    }
}
