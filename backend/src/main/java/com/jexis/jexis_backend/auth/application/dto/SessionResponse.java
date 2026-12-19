package com.jexis.jexis_backend.auth.application.dto;

import java.time.Instant;
import java.util.UUID;

public record SessionResponse(UUID id, String browser, String operatingSystem, String deviceType,
        Instant createdAt, Instant lastActiveAt, boolean current) {}
