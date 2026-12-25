package com.jexis.jexis_backend.entitlement.domain.entities;

import com.jexis.jexis_backend.account.domain.enums.AccountResource;
import com.jexis.jexis_backend.common.web.error.DomainException;
import java.util.Arrays;

public final class AssignmentValue {
    private AssignmentValue() {}

    public static void validate(Entitlement definition, String value) {
        if (value == null || value.isBlank() || value.length() > 255) throw new InvalidValue();
        if (Arrays.stream(AccountResource.values()).anyMatch(r -> r.entitlementKey().equals(definition.getKey()))) {
            if (!value.matches("[0-9]+")) throw new InvalidValue();
            try {
                Long.parseLong(value);
            } catch (NumberFormatException e) {
                throw new InvalidValue();
            }
        }
    }

    public static class InvalidValue extends DomainException {
        public InvalidValue() {
            super(400, "INVALID_ASSIGNMENT", "Invalid or duplicate entitlement assignment");
        }
    }
}
