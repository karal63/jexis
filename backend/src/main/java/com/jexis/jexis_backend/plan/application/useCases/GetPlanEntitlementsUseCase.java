package com.jexis.jexis_backend.plan.application.useCases;

import com.jexis.jexis_backend.entitlement.domain.entities.Entitlement;
import com.jexis.jexis_backend.plan.application.dto.CatalogLimitDto;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.jexis.jexis_backend.plan.domain.entities.PlanEntitlement;
import com.jexis.jexis_backend.plan.infrastructure.PlanEntitlementRepository;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class GetPlanEntitlementsUseCase {
    private final PlanEntitlementRepository planEntitlementRepository;

    @Transactional(readOnly = true)
    public Map<UUID, List<CatalogLimitDto>> catalogLimits(List<UUID> planIds) {
        if (planIds.isEmpty()) return Map.of();
        Map<UUID, Map<Entitlement, String>> assignments = new HashMap<>();
        for (var row : planEntitlementRepository.findCatalogAssignments(planIds)) {
            assignments.computeIfAbsent(row.getPlanId(), id -> new HashMap<>())
                    .put(row.getDefinition(), row.getLimitValue());
        }
        Map<UUID, List<CatalogLimitDto>> limits = new HashMap<>();
        assignments.forEach((id, values) -> limits.put(id, CatalogLimitDto.from(values)));
        return limits;
    }

    @Transactional(readOnly = true)
    public List<PlanEntitlement> execute(UUID planId) {
        return planEntitlementRepository.findByPlanId(planId);
    }
}
