package com.jexis.jexis_backend.subscription.application.dto;

import com.jexis.jexis_backend.plan.application.dto.CatalogLimitDto;
import com.jexis.jexis_backend.subscription.domain.enums.SubscriptionChangeType;
import com.jexis.jexis_backend.subscription.domain.enums.SubscriptionStatus;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public record AccountSubscriptionPlanResponseDto(
        UUID id,
        String name,
        String currentPlanName,
        String code,
        UUID subscriptionId,
        SubscriptionStatus status,
        Instant currentPeriodEnd,
        boolean cancelAtPeriodEnd,
        boolean canCancel,
        Map<UUID, SubscriptionChangeType> planChanges,
        UUID priceId,
        String priceInterval,
        Map<UUID, SubscriptionChangeType> priceChanges,
        UUID payableInvoiceId,
        boolean canChangePaymentMethod,
        List<CatalogLimitDto> limits
) {
}
