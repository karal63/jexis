package com.jexis.jexis_backend.member.application.dto;

import jakarta.validation.constraints.Size;

public record EditMemberDisplayNameDto(@Size(max = 100) String displayName) {
    public EditMemberDisplayNameDto {
        if (displayName != null) {
            displayName = displayName.isBlank() ? null : displayName.strip();
        }
    }
}
