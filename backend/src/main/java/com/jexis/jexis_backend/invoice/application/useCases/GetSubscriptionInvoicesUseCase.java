package com.jexis.jexis_backend.invoice.application.useCases;

import com.jexis.jexis_backend.invoice.application.dto.InvoiceResponseDto;
import com.jexis.jexis_backend.invoice.domain.entities.Invoice;
import com.jexis.jexis_backend.invoice.domain.enums.InvoiceStatus;
import com.jexis.jexis_backend.invoice.infrastructure.InvoiceRepository;
import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class GetSubscriptionInvoicesUseCase {
    private final InvoiceRepository invoiceRepository;

    @Transactional(readOnly = true)
    public Page<InvoiceResponseDto> execute(UUID subscriptionId, int page, int pageSize) {
        return invoiceRepository.findBySubscriptionId(
                subscriptionId,
                InvoicePages.newestFirst(page, pageSize)
        );
    }

    @Transactional(readOnly = true)
    public Page<InvoiceResponseDto> forAccount(UUID accountId, InvoiceStatus status, LocalDate from, LocalDate to,
            int page, int pageSize) {
        if (from != null && to != null && from.isAfter(to)) throw new InvoicePages.InvalidInvoiceQuery();
        return invoiceRepository.findForAccount(accountId, status,
                from == null ? null : from.atStartOfDay(),
                to == null ? null : to.plusDays(1).atStartOfDay(),
                InvoicePages.newestFirst(page, pageSize));
    }

    @Transactional(readOnly = true)
    public Optional<UUID> findLatestOpenInvoiceId(UUID subscriptionId) {
        return invoiceRepository.findFirstBySubscriptionIdAndStatusOrderByCreatedAtDescIdDesc(
                subscriptionId, InvoiceStatus.OPEN).map(Invoice::getId);
    }
}
