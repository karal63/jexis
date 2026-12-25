package com.jexis.jexis_backend.plan.application.dto;

import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.Pattern;
import lombok.Getter;
import lombok.Setter;

import java.util.UUID;

@Getter
@Setter
public class UpdatePlanDto {
    @Size(max = 255)
    @Pattern(regexp = "(?s).*\\S.*")
    private String name;

    @Size(max = 255)
    @Pattern(regexp = "(?s).*\\S.*")
    private String code;

    @Size(max = 255)
    private String description;
}
