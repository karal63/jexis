package com.jexis.jexis_backend.invoice.application.security;

import com.jexis.jexis_backend.account.application.security.AccountAuthorization;
import com.jexis.jexis_backend.invoice.application.useCases.GetInvoiceUseCase;
import com.jexis.jexis_backend.invoice.domain.entities.Invoice;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Component
@RequiredArgsConstructor
public class InvoiceAuthorization {
    private final GetInvoiceUseCase getInvoiceUseCase;
    private final AccountAuthorization accountAuthorization;

    public boolean canPay(UUID userId, UUID invoiceId) {
        Invoice invoice = getInvoiceUseCase.execute(invoiceId);
        return accountAuthorization.isOwner(userId, invoice.getSubscription().getAccount().getId());
    }
}
