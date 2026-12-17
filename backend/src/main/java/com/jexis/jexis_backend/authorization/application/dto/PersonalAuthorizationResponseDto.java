package com.jexis.jexis_backend.authorization.application.dto;

import com.jexis.jexis_backend.authorization.domain.entities.Authorization;
import com.jexis.jexis_backend.card.domain.enums.CardStatus;
import com.jexis.jexis_backend.authorization.domain.enums.AuthorizationStatus;
import java.time.LocalDateTime;
import java.util.UUID;

public record PersonalAuthorizationResponseDto(
        UUID id,
        String cardLast4,
        Boolean approved,
        String amount,
        String currency,
        AuthorizationStatus status,
        String merchantName,
        String merchantCategory,
        String merchantCity,
        String merchantCountry,
        LocalDateTime createdAt,
        boolean canFreezeCard) {

    public static PersonalAuthorizationResponseDto from(Authorization authorization) {
        var card = authorization.getCard();
        boolean canFreeze = Boolean.TRUE.equals(authorization.getApproved())
                && authorization.getStatus() == AuthorizationStatus.PENDING && card.getStatus() == CardStatus.active
                && !Boolean.TRUE.equals(card.getIsDeleted()) && !card.isReplacementPending();
        return new PersonalAuthorizationResponseDto(
                authorization.getId(), authorization.getCard().getLast4(), authorization.getApproved(),
                authorization.getAmount().toString(), authorization.getCurrency(), authorization.getStatus(),
                authorization.getMerchantName(), authorization.getMerchantCategory(),
                authorization.getMerchantCity(), authorization.getMerchantCountry(), authorization.getCreatedAt(), canFreeze);
    }
}
