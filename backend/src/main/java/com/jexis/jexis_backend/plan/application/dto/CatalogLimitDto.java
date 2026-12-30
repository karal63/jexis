package com.jexis.jexis_backend.plan.application.dto;

import com.jexis.jexis_backend.account.domain.enums.AccountResource;
import com.jexis.jexis_backend.entitlement.domain.entities.Entitlement;
import java.util.Comparator;
import java.util.List;
import java.util.Map;

// Decimal strings preserve the full range of supported limits in JavaScript.
public record CatalogLimitDto(AccountResource resource, String limit) {
    public static List<CatalogLimitDto> from(Map<Entitlement, String> values) {
        return values.keySet().stream()
                .filter(Entitlement::isShowInCatalog)
                .sorted(Comparator.comparingInt(Entitlement::getDisplayOrder).thenComparing(Entitlement::getKey))
                .<CatalogLimitDto>mapMulti((definition, output) -> {
                    Long limit = AccountResource.parseLimit(values.get(definition));
                    if (limit == null) return;
                    // Members and cardholders are counted independently against the same entitlement.
                    for (AccountResource resource : AccountResource.values()) {
                        if (resource.entitlementKey().equals(definition.getKey())) {
                            output.accept(new CatalogLimitDto(resource, limit.toString()));
                        }
                    }
                }).toList();
    }
}
