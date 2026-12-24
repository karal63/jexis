package com.jexis.jexis_backend.admin;

import java.util.List;
import org.springframework.data.domain.Page;

public record AdminPage<T>(List<T> items, int page, int pageSize, long total, int pages) {
    public static <T> AdminPage<T> of(Page<T> page) {
        return new AdminPage<>(page.getContent(), page.getNumber() + 1, page.getSize(),
                page.getTotalElements(), page.getTotalPages());
    }
}
