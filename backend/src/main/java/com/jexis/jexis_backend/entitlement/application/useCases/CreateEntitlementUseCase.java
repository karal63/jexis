package com.jexis.jexis_backend.entitlement.application.useCases;

import com.jexis.jexis_backend.admin.BillingConflict;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.jexis.jexis_backend.entitlement.application.dto.CreateEntitlementDto;
import com.jexis.jexis_backend.entitlement.domain.entities.Entitlement;
import com.jexis.jexis_backend.entitlement.infrastructure.EntitlementRepository;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class CreateEntitlementUseCase {
    private final EntitlementRepository entitlementRepository;

    @Transactional
    public Entitlement execute(CreateEntitlementDto dto) {
        if (entitlementRepository.existsByKey(dto.getKey())) throw new BillingConflict();
        Entitlement entitlement = new Entitlement(
                dto.getKey(),
                dto.getType(),
                dto.getDescription());
        if (dto.getShowInCatalog() != null) entitlement.setShowInCatalog(dto.getShowInCatalog());
        if (dto.getDisplayOrder() != null) entitlement.setDisplayOrder(dto.getDisplayOrder());
        return entitlementRepository.save(entitlement);
    }
}
