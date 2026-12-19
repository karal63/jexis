package com.jexis.jexis_backend.invoice.application.dto;

import java.util.List;

public record InvoicePageResponseDto(
        List<InvoiceResponseDto> items,
        int page,
        int pageSize,
        long totalItems,
        int totalPages
) {
}
