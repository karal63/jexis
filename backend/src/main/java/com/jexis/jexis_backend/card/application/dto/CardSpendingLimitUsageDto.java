package com.jexis.jexis_backend.card.application.dto;

import com.jexis.jexis_backend.card.domain.enums.SpendingInterval;
import java.time.Instant;

public record CardSpendingLimitUsageDto(
        SpendingInterval interval,
        long amount,
        Long postedAmount,
        Long pendingAmount,
        Instant resetsAt
) {}
