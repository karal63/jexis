package com.jexis.jexis_backend.invoice.application.useCases;

import com.jexis.jexis_backend.invoice.domain.entities.Invoice;
import com.jexis.jexis_backend.invoice.domain.enums.InvoiceStatus;
import com.jexis.jexis_backend.invoice.domain.exceptions.InvoiceNotOpenException;
import com.jexis.jexis_backend.stripe.application.useCases.invoice.PayStripeInvoiceUseCase;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class PayInvoiceUseCase {
    private final PayStripeInvoiceUseCase payStripeInvoiceUseCase;
    private final GetInvoiceUseCase getInvoiceUseCase;

    public void execute(UUID invoiceId) {
        Invoice invoice = getInvoiceUseCase.execute(invoiceId);
        if (invoice.getStatus() != InvoiceStatus.OPEN) throw new InvoiceNotOpenException();
        payStripeInvoiceUseCase.execute(invoice.getStripeInvoiceId());
    }
}
