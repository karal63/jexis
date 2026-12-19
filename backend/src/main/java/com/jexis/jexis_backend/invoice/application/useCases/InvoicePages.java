package com.jexis.jexis_backend.invoice.application.useCases;

import com.jexis.jexis_backend.common.web.error.DomainException;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;

final class InvoicePages {
    private InvoicePages() {}

    static PageRequest newestFirst(int page, int pageSize) {
        if (page < 1 || pageSize < 1 || pageSize > 100) throw new InvalidInvoiceQuery();
        return PageRequest.of(page - 1, pageSize, Sort.by(Sort.Direction.DESC, "createdAt", "id"));
    }

    static class InvalidInvoiceQuery extends DomainException {
        InvalidInvoiceQuery() {
            super(400, "INVALID_REQUEST_PARAMETER", "Invalid invoice date range or pagination");
        }
    }
}
