package com.jexis.jexis_backend.invoice.application.useCases;

import com.jexis.jexis_backend.invoice.application.dto.InvoiceResponseDto;
import com.jexis.jexis_backend.invoice.infrastructure.InvoiceRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class GetAllInvoicesUseCase {
    private final InvoiceRepository invoiceRepository;

    @Transactional(readOnly = true)
    public Page<InvoiceResponseDto> execute(int page, int pageSize) {
        return invoiceRepository.listAll(InvoicePages.newestFirst(page, pageSize))
                .map(i -> new InvoiceResponseDto(i.id(), i.subscriptionId(), i.invoiceNumber(), i.createdAt(),
                        i.amountDue(), i.amountPaid(), i.amountRemaining(), i.currency(), i.status(), null, null));
    }
}
