package com.jexis.jexis_backend.audit.domain;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.Immutable;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Immutable
@Table(name = "audit_logs")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class AuditLog {
    public enum ActorType { USER, SYSTEM, STRIPE }
    public enum ResourceType { INVITATION, MEMBER, WALLET, CARDHOLDER, CARD, BANK_ACCOUNT, TRANSFER, ACCOUNT, SUBSCRIPTION, DISPUTE }
    public record Change(String before, String after) {}

    @Id @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @Column(name = "account_id", nullable = false)
    private UUID accountId;
    @Column(name = "actor_id")
    private UUID actorId;
    @Column(name = "actor_name", nullable = false, length = 512)
    private String actorName;
    @Enumerated(EnumType.STRING)
    @Column(name = "actor_type", nullable = false, length = 32)
    private ActorType actorType;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 80)
    private AuditAction action;
    @Enumerated(EnumType.STRING)
    @Column(name = "resource_type", nullable = false, length = 48)
    private ResourceType resourceType;
    @Column(name = "resource_id", nullable = false)
    private UUID resourceId;
    @Column(name = "resource_name", nullable = false, length = 512)
    private String resourceName;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "jsonb")
    private Map<String, Change> changes;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "jsonb")
    private Map<String, String> metadata;
    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    public AuditLog(UUID accountId, UUID actorId, String actorName, ActorType actorType,
            AuditAction action, ResourceType resourceType, UUID resourceId, String resourceName,
            Map<String, Change> changes, Map<String, String> metadata) {
        this.accountId = accountId;
        this.actorId = actorId;
        this.actorName = actorName;
        this.actorType = actorType;
        this.action = action;
        this.resourceType = resourceType;
        this.resourceId = resourceId;
        this.resourceName = resourceName;
        this.changes = Map.copyOf(changes);
        this.metadata = Map.copyOf(metadata);
        this.createdAt = Instant.now();
    }
}
