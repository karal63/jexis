package com.jexis.jexis_backend.invoice.application.dto;

import java.util.List;

public record InvoicePageAdminResponseDto(
        List<InvoiceResponseDto> items,
        int page,
        int pageSize,
        long totalItems,
        int totalPages
) {
    // Preserve the original admin field names for existing clients.
    public long getTotal() { return totalItems; }
    public int getPages() { return totalPages; }
}
