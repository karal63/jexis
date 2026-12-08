package com.jexis.jexis_backend.card.application.dto;

import jakarta.validation.constraints.NotNull;
import java.util.UUID;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class CreateCardDto {
    @NotNull(message = "Account id cannot be blank")
    private UUID accountId;

    @NotNull(message = "Card holder id cannot be blank")
    private UUID cardHolderId;

    @NotNull(message = "Wallet id cannot be blank")
    private UUID walletId;

    // Legacy callers may send the user ID. The cardholder sets the actual assignment.
    private UUID userId;
}
