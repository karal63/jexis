package com.jexis.jexis_backend.plan.presentation;

import com.jexis.jexis_backend.admin.AdminActionController.Reason;
import com.jexis.jexis_backend.auth.application.security.StepUpService.Purpose;
import com.jexis.jexis_backend.auth.infrastructure.security.RequireStepUp;
import java.util.List;
import java.util.UUID;

import com.jexis.jexis_backend.common.dtoHelpers.DtoHelper;
import com.jexis.jexis_backend.plan.application.dto.*;
import com.jexis.jexis_backend.plan.application.useCases.*;
import com.jexis.jexis_backend.plan.domain.entities.Plan;
import com.jexis.jexis_backend.plan.domain.entities.PlanEntitlement;
import com.jexis.jexis_backend.plan.domain.entities.Price;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/admin/plans")
@RequiredArgsConstructor
public class PlanController {
    private final CreatePlanUseCase createPlanUseCase;
    private final GetAllPlansUseCase getAllPlansUseCase;
    private final GetPlanEntitlementsUseCase getPlanEntitlementsUseCase;
    private final SavePlanEntitlementsUseCase savePlanEntitlementsUseCase;
    private final DeletePlanUseCase deletePlanUseCase;
    private final UpdatePlanUseCase updatePlanUseCase;
    private final GetPlanPricesUseCase getPlanPricesUseCase;
    private final CreatePriceUseCase createPriceUseCase;
    private final GetPlanPriceUseCase getPlanPriceUseCase;
    private final UpdatePriceUseCase updatePriceUseCase;
    private final DtoHelper dtoHelper;
    private final SetDefaultPriceUseCase setDefaultPriceUseCase;
    private final PublishPlanUseCase publishPlanUseCase;

    @PostMapping
    @PreAuthorize("@adminAuthorization.has('PLANS_WRITE')")
    @RequireStepUp(Purpose.ADMIN_ACTION)
    public Plan create(@Valid @RequestBody CreatePlanDto dto,
            @RequestParam(required = false) Reason reason) {
        return createPlanUseCase.execute(dto);
    }

    @GetMapping
    @PreAuthorize("@adminAuthorization.has('PLANS_READ')")
    public List<PlanResponseDto> list() {
        List<Plan> plans = getAllPlansUseCase.execute();
        return plans.stream().map(dtoHelper::toPlanDto).toList();
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("@adminAuthorization.has('PLANS_WRITE')")
    @RequireStepUp(Purpose.ADMIN_ACTION)
    public void delete(@PathVariable UUID id,
            @RequestParam(required = false) Reason reason) {
        deletePlanUseCase.execute(id);
    }

    @PatchMapping("/{id}")
    @PreAuthorize("@adminAuthorization.has('PLANS_WRITE')")
    @RequireStepUp(Purpose.ADMIN_ACTION)
    public Plan update(@PathVariable UUID id, @Valid @RequestBody UpdatePlanDto dto,
            @RequestParam(required = false) Reason reason) {
        return updatePlanUseCase.execute(id, dto);
    }

    @PatchMapping("/{id}/publish")
    @PreAuthorize("@adminAuthorization.has('PLANS_WRITE')")
    @RequireStepUp(Purpose.ADMIN_ACTION)
    public Plan publish(@PathVariable UUID id,
            @RequestParam(required = false) Reason reason) {
        return publishPlanUseCase.execute(id);
    }

    @PatchMapping("/{planId}/set-default-price")
    @PreAuthorize("@adminAuthorization.has('PLANS_WRITE')")
    @RequireStepUp(Purpose.ADMIN_ACTION)
    public void setDefaultPrice(@PathVariable UUID planId, @Valid @RequestBody SetDefaultPriceDto dto,
            @RequestParam(required = false) Reason reason) {
        setDefaultPriceUseCase.execute(planId, dto);
    }

    @GetMapping("/{id}/entitlements")
    @PreAuthorize("@adminAuthorization.has('ENTITLEMENTS_READ')")
    public List<PlanEntitlement> listEntitlements(@PathVariable UUID id) {
        return getPlanEntitlementsUseCase.execute(id);
    }

    @PostMapping("/{id}/entitlements")
    @PreAuthorize("@adminAuthorization.has('ENTITLEMENTS_WRITE')")
    @RequireStepUp(Purpose.ADMIN_ACTION)
    public List<PlanEntitlement> savePlanEntitlements(@PathVariable UUID id, @Valid @RequestBody List<SavePlanEntitlementDto> dtos,
            @RequestParam(required = false) Reason reason) {
        return savePlanEntitlementsUseCase.execute(id, dtos);
    }

    @GetMapping("/{id}/prices")
    @PreAuthorize("@adminAuthorization.has('PLANS_READ')")
    public List<Price> getPlanPrices(@PathVariable UUID id) {
        return getPlanPricesUseCase.execute(id);
    }

    @PostMapping("/{id}/prices")
    @PreAuthorize("@adminAuthorization.has('PLANS_WRITE')")
    @RequireStepUp(Purpose.ADMIN_ACTION)
    public Price createPrice(@PathVariable UUID id, @Valid @RequestBody CreatePriceDto dto,
            @RequestParam(required = false) Reason reason) {
        return createPriceUseCase.execute(id, dto);
    }

    @GetMapping("/prices/{priceId}")
    @PreAuthorize("@adminAuthorization.has('PLANS_READ')")
    public Price getPrice(@PathVariable UUID priceId) {
        return getPlanPriceUseCase.execute(priceId);
    }

    @PatchMapping("/prices/{priceId}")
    @PreAuthorize("@adminAuthorization.has('PLANS_WRITE')")
    @RequireStepUp(Purpose.ADMIN_ACTION)
    public Price updatePrice(@PathVariable UUID priceId, @Valid @RequestBody UpdatePriceDto dto,
            @RequestParam(required = false) Reason reason) {
        return updatePriceUseCase.execute(priceId, dto);
    }


}
