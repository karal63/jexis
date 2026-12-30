package com.jexis.jexis_backend.entitlement.application.useCases;

import java.util.UUID;
import com.jexis.jexis_backend.admin.BillingConflict;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.jexis.jexis_backend.entitlement.application.dto.UpdateEntitlementDto;
import com.jexis.jexis_backend.entitlement.domain.entities.Entitlement;
import com.jexis.jexis_backend.entitlement.domain.exceptions.EntitlementNotFoundException;
import com.jexis.jexis_backend.entitlement.infrastructure.EntitlementRepository;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class UpdateEntitlementUseCase {
    private final EntitlementRepository entitlementRepository;

    @Transactional
    public Entitlement execute(UUID id, UpdateEntitlementDto dto) {
        Entitlement entitlement = entitlementRepository.findById(id)
                .orElseThrow(EntitlementNotFoundException::new);
        if (!entitlement.getKey().equals(dto.getKey()) && (!entitlement.getPlanEntitlements().isEmpty()
                || !entitlement.getSubscriptionEntitlements().isEmpty())) throw new BillingConflict();

        entitlement.setKey(dto.getKey());
        entitlement.setType(dto.getType());
        entitlement.setDescription(dto.getDescription());

        if (dto.getShowInCatalog() != null) entitlement.setShowInCatalog(dto.getShowInCatalog());
        if (dto.getDisplayOrder() != null) entitlement.setDisplayOrder(dto.getDisplayOrder());
        return entitlementRepository.save(entitlement);
    }
}
