package com.jexis.jexis_backend.auth.domain.entities;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.*;

@Entity
@Table(name = "two_factor_recovery_codes")
@NoArgsConstructor
public class RecoveryCode {
    @Id @GeneratedValue private UUID id;
    private UUID userId;
    @Column(length = 64) private String codeHash;
    private Instant usedAt;

    public RecoveryCode(UUID userId, String codeHash) {
        this.userId = userId;
        this.codeHash = codeHash;
    }
}
