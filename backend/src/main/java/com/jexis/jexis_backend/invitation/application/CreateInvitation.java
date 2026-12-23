package com.jexis.jexis_backend.invitation.application;

import com.jexis.jexis_backend.common.ratelimit.RateLimitService;
import com.jexis.jexis_backend.member.domain.enums.Role;
import jakarta.validation.constraints.*;

public record CreateInvitation(@NotBlank @Email @Size(max = 255) String email, @NotNull Role role) {
    public CreateInvitation {
        if (email != null) email = RateLimitService.normalizeEmail(email);
    }

    @AssertTrue(message = "Only members and admins can be invited")
    public boolean isAssignable() {
        return role == Role.MEMBER || role == Role.ADMIN;
    }
}
