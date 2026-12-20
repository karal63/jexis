package com.jexis.jexis_backend.auth.domain.entities;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.*;

@Entity
@Table(name = "two_factor_challenges")
@Getter @Setter @NoArgsConstructor
public class TwoFactorChallenge {
    @Id @GeneratedValue private UUID id;
    private UUID userId;
    private UUID sessionId;
    @Column(length = 64) private String tokenHash;
    private String purpose;
    @Column(length = 64) private String operationHash;
    private byte[] pendingSecret;
    private int attempts;
    private boolean verified;
    private Instant expiresAt;
}
