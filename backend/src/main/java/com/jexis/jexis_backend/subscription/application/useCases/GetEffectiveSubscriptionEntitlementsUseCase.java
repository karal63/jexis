package com.jexis.jexis_backend.subscription.application.useCases;

import com.jexis.jexis_backend.entitlement.domain.entities.Entitlement;
import com.jexis.jexis_backend.plan.application.dto.CatalogLimitDto;
import com.jexis.jexis_backend.plan.infrastructure.PlanEntitlementRepository;
import com.jexis.jexis_backend.subscription.application.dto.EffectiveSubscriptionEntitlementDto;
import com.jexis.jexis_backend.subscription.domain.entities.Subscription;
import com.jexis.jexis_backend.subscription.infrastructure.SubscriptionEntitlementRepository;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class GetEffectiveSubscriptionEntitlementsUseCase {
    private final GetSubscriptionUseCase getSubscriptionUseCase;
    private final PlanEntitlementRepository planEntitlementRepository;
    private final SubscriptionEntitlementRepository subscriptionEntitlementRepository;

    @Transactional(readOnly = true)
    public List<EffectiveSubscriptionEntitlementDto> execute(UUID subscriptionId) {
        return resolve(getSubscriptionUseCase.execute(subscriptionId)).values().stream()
                .map(item -> toDto(item.definition(), item.value(), item.source())).toList();
    }

    @Transactional(readOnly = true)
    public List<CatalogLimitDto> catalogLimits(Subscription subscription) {
        Map<Entitlement, String> values = new LinkedHashMap<>();
        resolve(subscription).values().forEach(item -> values.put(item.definition(), item.value()));
        return CatalogLimitDto.from(values);
    }

    private record Resolved(Entitlement definition, String value, EffectiveSubscriptionEntitlementDto.Source source) {}

    private Map<UUID, Resolved> resolve(Subscription subscription) {
        Map<UUID, Resolved> result = new LinkedHashMap<>();
        for (var item : planEntitlementRepository.findByPlanId(subscription.getPlan().getId())) {
            var definition = item.getEntitlement();
            result.put(definition.getId(), new Resolved(definition, item.getValue(),
                    EffectiveSubscriptionEntitlementDto.Source.PLAN));
        }
        for (var item : subscriptionEntitlementRepository.findBySubscriptionId(subscription.getId())) {
            var definition = item.getEntitlement();
            result.put(definition.getId(), new Resolved(definition, item.getValue(),
                    EffectiveSubscriptionEntitlementDto.Source.SUBSCRIPTION));
        }
        return result;
    }

    private EffectiveSubscriptionEntitlementDto toDto(
            Entitlement entitlement,
            String value,
            EffectiveSubscriptionEntitlementDto.Source source
    ) {
        return new EffectiveSubscriptionEntitlementDto(
                entitlement.getId(),
                entitlement.getKey(),
                entitlement.getType(),
                entitlement.getDescription(),
                value,
                source
        );
    }
}
