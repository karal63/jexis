package com.jexis.jexis_backend.admin;

import com.jexis.jexis_backend.common.web.error.DomainException;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;

public final class AdminQuery {
    private AdminQuery() {}

    public static class InvalidQuery extends DomainException {
        public InvalidQuery() {
            super(400, "INVALID_QUERY", "Invalid pagination, filter or sort parameter");
        }
    }

    public static PageRequest page(int page, int size, Sort sort) {
        if (page < 1 || size < 1 || size > 100 || (long) (page - 1) * size > Integer.MAX_VALUE)
            throw new InvalidQuery();
        return PageRequest.of(page - 1, size, sort);
    }

    public static Sort.Direction direction(String direction) {
        return direction == null ? Sort.Direction.DESC :
                Sort.Direction.fromOptionalString(direction).orElseThrow(InvalidQuery::new);
    }

    // Private console searches use the header. Keep the existing directory query parameters compatible.
    public static String search(String encoded, String fallback) {
        try {
            String value = encoded == null ? fallback : URLDecoder.decode(encoded, StandardCharsets.UTF_8);
            if (value != null && (value.length() > 320 || value.indexOf(0) >= 0)) throw new InvalidQuery();
            return value == null || value.isBlank() ? null : value.strip();
        } catch (IllegalArgumentException ex) {
            throw new InvalidQuery();
        }
    }

    public static String literal(String term) {
        return term == null ? null : term.toLowerCase(Locale.ROOT)
                .replace("!", "!!").replace("%", "!%").replace("_", "!_");
    }
}
