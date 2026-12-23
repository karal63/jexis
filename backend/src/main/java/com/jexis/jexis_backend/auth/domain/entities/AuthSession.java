package com.jexis.jexis_backend.auth.domain.entities;

import com.jexis.jexis_backend.user.domain.entities.User;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

// Token rotation must not overwrite an activity update from a concurrent request.
@org.hibernate.annotations.DynamicUpdate
@Entity
@Table(name = "auth_sessions")
@Getter
@Setter
@NoArgsConstructor
public class AuthSession {
    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(nullable = false, length = 64)
    private String refreshTokenHash;

    @Column(nullable = false)
    private Instant expiresAt;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    private Instant revokedAt;
    private Instant recoveryUntil;

    @Column(nullable = false)
    private boolean totpVerified;

    @Column(length = 64)
    private String browser;

    @Column(length = 64)
    private String operatingSystem;

    @Column(length = 32)
    private String deviceType;

    private Instant lastActiveAt;

    public AuthSession(UUID id, User user, String refreshTokenHash, Instant expiresAt) {
        this.id = id;
        this.user = user;
        this.refreshTokenHash = refreshTokenHash;
        this.expiresAt = expiresAt;
        this.createdAt = Instant.now();
        this.lastActiveAt = createdAt;
    }
}
