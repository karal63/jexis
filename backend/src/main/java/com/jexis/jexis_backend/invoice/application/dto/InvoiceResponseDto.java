package com.jexis.jexis_backend.invoice.application.dto;

import com.jexis.jexis_backend.invoice.domain.enums.InvoiceStatus;
import java.time.LocalDateTime;
import java.util.UUID;

public record InvoiceResponseDto(
        UUID id,
        UUID subscriptionId,
        String invoiceNumber,
        LocalDateTime createdAt,
        Long amountDue,
        Long amountPaid,
        Long amountRemaining,
        String currency,
        InvoiceStatus status,
        String invoicePdf,
        String hostedInvoiceUrl
) {}
