package com.jexis.jexis_backend.plan.presentation;

import com.jexis.jexis_backend.common.dtoHelpers.DtoHelper;
import com.jexis.jexis_backend.plan.application.dto.CatalogLimitDto;
import com.jexis.jexis_backend.plan.application.dto.CatalogPriceResponseDto;
import com.jexis.jexis_backend.plan.application.dto.PlanResponseDto;
import com.jexis.jexis_backend.plan.application.useCases.GetPlanEntitlementsUseCase;
import com.jexis.jexis_backend.plan.application.useCases.GetPublicPlanUseCase;
import com.jexis.jexis_backend.plan.application.useCases.GetPublicPlansUseCase;
import com.jexis.jexis_backend.plan.domain.entities.Plan;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequiredArgsConstructor
public class PublicPlanController {
    private final GetPublicPlansUseCase getPublicPlansUseCase;
    private final GetPublicPlanUseCase getPublicPlanUseCase;
    private final DtoHelper dtoHelper;
    private final GetPlanEntitlementsUseCase entitlements;

    @GetMapping("/plans")
    public List<PlanResponseDto> list() {
        List<Plan> plans = getPublicPlansUseCase.execute();
        var limits = entitlements.catalogLimits(plans.stream().map(Plan::getId).toList());
        return plans.stream().map(plan -> toPublicPlan(plan, limits.getOrDefault(plan.getId(), List.of()))).toList();
    }

    @GetMapping("/plans/{id}")
    public PlanResponseDto get(@PathVariable UUID id) {
        Plan plan = getPublicPlanUseCase.execute(id);
        return toPublicPlan(plan, entitlements.catalogLimits(List.of(id)).getOrDefault(id, List.of()));
    }

    private PlanResponseDto toPublicPlan(Plan plan, List<CatalogLimitDto> limits) {
        PlanResponseDto response = dtoHelper.toPlanDto(plan);
        response.setPrices(plan.getCheckoutPrices().stream().map(CatalogPriceResponseDto::new).toList());
        response.setLimits(limits);
        return response;
    }
}
