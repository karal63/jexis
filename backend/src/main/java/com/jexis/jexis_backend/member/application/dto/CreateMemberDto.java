package com.jexis.jexis_backend.member.application.dto;

import java.util.UUID;

import com.jexis.jexis_backend.member.domain.enums.Role;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record CreateMemberDto(
        @NotNull UUID accountId,
        UUID userId,
        @NotNull Role role,
        @Size(min = 1, max = 80) String publicId
) {
    public CreateMemberDto {
        if (publicId != null) publicId = publicId.strip();
    }

    public CreateMemberDto(UUID accountId, UUID userId, Role role) {
        this(accountId, userId, role, null);
    }

    @AssertTrue(message = "Specify exactly one user ID or public ID")
    public boolean isUserIdentifierValid() {
        return (userId == null) != (publicId == null);
    }

    @AssertTrue(message = "The owner role cannot be assigned")
    public boolean isAssignableRole() {
        return role != Role.OWNER;
    }
}
