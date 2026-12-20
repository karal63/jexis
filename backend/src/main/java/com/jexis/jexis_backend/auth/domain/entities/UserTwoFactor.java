package com.jexis.jexis_backend.auth.domain.entities;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.*;

@Entity
@Table(name = "user_two_factor")
@Getter @Setter @NoArgsConstructor
public class UserTwoFactor {
    @Id private UUID userId;
    private byte[] encryptedSecret;
    private Instant enabledAt;
    private long lastUsedTimeStep;
}
