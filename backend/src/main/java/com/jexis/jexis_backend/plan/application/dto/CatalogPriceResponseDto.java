package com.jexis.jexis_backend.plan.application.dto;

import com.jexis.jexis_backend.plan.domain.entities.Price;
import java.util.UUID;

public record CatalogPriceResponseDto(UUID id, String currency, long unitAmount, String interval, int intervalCount) {
    public CatalogPriceResponseDto(Price price) {
        this(price.getId(), price.getCurrency(), price.getUnitAmount(), price.getInterval(), price.getIntervalCount());
    }
}
