package com.jexis.jexis_backend.subscription.application.dto;

import com.jexis.jexis_backend.subscription.domain.enums.SubscriptionStatus;
import java.time.Instant;
import java.util.UUID;

public record AccountSubscriptionPlanResponseDto(
        UUID id,
        String name,
        String code,
        UUID subscriptionId,
        SubscriptionStatus status,
        Instant currentPeriodEnd,
        boolean cancelAtPeriodEnd,
        boolean canCancel
) {
}
