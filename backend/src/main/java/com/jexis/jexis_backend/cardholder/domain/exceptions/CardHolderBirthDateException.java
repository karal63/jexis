package com.jexis.jexis_backend.cardholder.domain.exceptions;

import com.jexis.jexis_backend.common.web.error.DomainException;

public class CardHolderBirthDateException extends DomainException {
    public CardHolderBirthDateException() {
        super(400, "CARDHOLDER_BIRTH_DATE_INVALID", "The cardholder must be older than 13 years of age");
    }
}
