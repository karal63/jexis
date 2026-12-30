package com.jexis.jexis_backend.entitlement.application.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.NotBlank;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class CreateEntitlementDto {
    @NotBlank
    @Size(max = 255)
    private String key;

    @NotBlank
    @Size(max = 255)
    private String type;

    @Size(max = 255)
    private String description;

    private Boolean showInCatalog;

    @Min(0)
    private Integer displayOrder;
}
