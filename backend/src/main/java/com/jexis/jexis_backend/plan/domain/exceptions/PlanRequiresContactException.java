package com.jexis.jexis_backend.plan.domain.exceptions;

import com.jexis.jexis_backend.common.web.error.DomainException;
import org.springframework.http.HttpStatus;

public class PlanRequiresContactException extends DomainException {
    public PlanRequiresContactException() {
        super(HttpStatus.BAD_REQUEST.value(), "PLAN_REQUIRES_CONTACT", "Contact sales to choose this plan");
    }
}
