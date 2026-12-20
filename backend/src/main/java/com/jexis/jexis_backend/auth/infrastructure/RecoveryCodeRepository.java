package com.jexis.jexis_backend.auth.infrastructure;

import com.jexis.jexis_backend.auth.domain.entities.RecoveryCode;
import java.time.Instant;
import java.util.UUID;
import org.springframework.data.jpa.repository.*;

public interface RecoveryCodeRepository extends JpaRepository<RecoveryCode, UUID> {
    long countByUserIdAndUsedAtIsNull(UUID userId);
    void deleteByUserId(UUID userId);

    @Modifying
    @Query("update RecoveryCode c set c.usedAt = :now where c.userId = :userId and c.codeHash = :hash and c.usedAt is null")
    int redeem(UUID userId, String hash, Instant now);
}
