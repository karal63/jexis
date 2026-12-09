package com.jexis.jexis_backend.authorization.application.useCases;

import java.util.Locale;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

final class AuthorizationListQuery {
    private AuthorizationListQuery() {
    }

    static Pageable pageable(int page, int pageSize, String sortBy, String sortDirection) {
        Sort.Direction direction = sortDirection == null || sortDirection.isBlank()
                ? Sort.Direction.DESC
                : Sort.Direction.fromString(sortDirection);

        String property = switch (sortBy == null ? "" : sortBy.trim().toLowerCase(Locale.ROOT)) {
            case "amount" -> "amount";
            case "status" -> "status";
            case "merchantname" -> "merchantName";
            case "merchantcategory" -> "merchantCategory";
            case "merchantcity" -> "merchantCity";
            case "merchantcountry" -> "merchantCountry";
            default -> "createdAt";
        };

        return PageRequest.of(Math.max(0, page - 1), pageSize, Sort.by(direction, property));
    }

    static String normalizeSearch(String value) {
        return value == null || value.isBlank() ? null : value.trim().toLowerCase(Locale.ROOT);
    }
}
