package com.jexis.jexis_backend.entitlement.presentation;

import com.jexis.jexis_backend.admin.AdminActionController.Reason;
import com.jexis.jexis_backend.auth.application.security.StepUpService.Purpose;
import com.jexis.jexis_backend.auth.infrastructure.security.RequireStepUp;
import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import com.jexis.jexis_backend.entitlement.application.dto.CreateEntitlementDto;
import com.jexis.jexis_backend.entitlement.application.dto.UpdateEntitlementDto;
import com.jexis.jexis_backend.entitlement.application.useCases.CreateEntitlementUseCase;
import com.jexis.jexis_backend.entitlement.application.useCases.DeleteEntitlementUseCase;
import com.jexis.jexis_backend.entitlement.application.useCases.GetEntitlementsUseCase;
import com.jexis.jexis_backend.entitlement.application.useCases.UpdateEntitlementUseCase;
import com.jexis.jexis_backend.entitlement.domain.entities.Entitlement;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/admin/entitlements")
@RequiredArgsConstructor
public class EntitlementController {
    private final CreateEntitlementUseCase createEntitlementUseCase;
    private final GetEntitlementsUseCase getEntitlementsUseCase;
    private final UpdateEntitlementUseCase updateEntitlementUseCase;
    private final DeleteEntitlementUseCase deleteEntitlementUseCase;

    @PostMapping
    @PreAuthorize("@adminAuthorization.has('ENTITLEMENTS_WRITE')")
    @RequireStepUp(Purpose.ADMIN_ACTION)
    public Entitlement create(@Valid @RequestBody CreateEntitlementDto dto,
            @RequestParam(required = false) Reason reason) {
        return createEntitlementUseCase.execute(dto);
    }

    @GetMapping
    @PreAuthorize("@adminAuthorization.has('ENTITLEMENTS_READ')")
    public List<Entitlement> list() {
        return getEntitlementsUseCase.execute();
    }

    @PutMapping("/{id}")
    @PreAuthorize("@adminAuthorization.has('ENTITLEMENTS_WRITE')")
    @RequireStepUp(Purpose.ADMIN_ACTION)
    public Entitlement update(@PathVariable UUID id, @Valid @RequestBody UpdateEntitlementDto dto,
            @RequestParam(required = false) Reason reason) {
        return updateEntitlementUseCase.execute(id, dto);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("@adminAuthorization.has('ENTITLEMENTS_WRITE')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @RequireStepUp(Purpose.ADMIN_ACTION)
    public void delete(@PathVariable UUID id, @RequestParam(required = false) Reason reason) {
        deleteEntitlementUseCase.execute(id);
    }
}
