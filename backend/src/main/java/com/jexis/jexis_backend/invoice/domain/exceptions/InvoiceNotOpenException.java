package com.jexis.jexis_backend.invoice.domain.exceptions;

import com.jexis.jexis_backend.common.web.error.DomainException;

public class InvoiceNotOpenException extends DomainException {
    public InvoiceNotOpenException() {
        super(409, "INVOICE_NOT_OPEN", "The invoice is no longer open");
    }
}
