package com.jexis.jexis_backend.cardholder.application.dto;

import java.time.Instant;

public record CardHolderTermsAcceptance(Instant acceptedAt, String ipAddress, String userAgent) {
}
