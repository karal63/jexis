package com.jexis.jexis_backend.wallet.domain.exceptions;

import com.jexis.jexis_backend.common.web.error.DomainException;

public class OutboundTransferRejectedException extends DomainException {
    public OutboundTransferRejectedException(Throwable cause) {
        super(422, "OUTBOUND_TRANSFER_REJECTED", "Stripe rejected the outbound transfer");
        initCause(cause);
    }
}
