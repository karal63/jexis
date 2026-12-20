package com.jexis.jexis_backend.auth.infrastructure;

import com.jexis.jexis_backend.auth.domain.entities.TwoFactorChallenge;
import java.time.Instant;
import java.util.*;
import org.springframework.data.jpa.repository.*;

public interface TwoFactorChallengeRepository extends JpaRepository<TwoFactorChallenge, UUID> {
    @Query("select c.userId from TwoFactorChallenge c where c.tokenHash = :hash")
    Optional<UUID> owner(String hash);
    Optional<TwoFactorChallenge> findByTokenHashAndUserIdAndExpiresAtAfter(String hash, UUID userId, Instant now);
    void deleteByUserIdAndPurpose(UUID userId, String purpose);
    void deleteByUserId(UUID userId);

    @Modifying
    @Query("delete from TwoFactorChallenge c where c.expiresAt <= :now")
    void purge(Instant now);
}
