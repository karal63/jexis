package com.jexis.jexis_backend.admin;

import com.jexis.jexis_backend.common.web.error.DomainException;

public class BillingConflict extends DomainException {
    public BillingConflict() {
        super(409, "BILLING_CONFLICT", "Billing data changed or the operation is unavailable. Refresh before continuing.");
    }
}
