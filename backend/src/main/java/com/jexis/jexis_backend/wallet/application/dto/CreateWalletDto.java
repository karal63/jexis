package com.jexis.jexis_backend.wallet.application.dto;

import java.util.UUID;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * CreateWalletDto
 *
 * Data Transfer Object used for wallet creation requests. It encapsulates the
 * necessary data required to create a new wallet, such as the wallet name and
 * owner ID.
 *
 * Author: Leo
 */
public class CreateWalletDto {
    @NotNull(message = "Account id is required")
    private UUID accountId;

    @NotBlank(message = "Wallet name is required")
    @Size(max = 100, message = "Wallet name must be at most 100 characters")
    private String name;

    public UUID getAccountId() {
        return accountId;
    }

    public String getName() {
        return name;
    }
}
