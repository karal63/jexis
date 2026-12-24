package com.jexis.jexis_backend.admin;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.AllArgsConstructor;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.Immutable;

@Entity
@Immutable
@Table(name = "admin_audit_events")
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@AllArgsConstructor
class AdminAuditEvent {
    @Id private UUID id;
    private UUID requestId;
    private UUID actorId;
    private String action;
    private String operation;
    private UUID targetId;
    private UUID accountId;
    private String outcome;
    private String reason;
    @Column(length = 48)
    private String operatorReason;
    private Instant createdAt;
}
