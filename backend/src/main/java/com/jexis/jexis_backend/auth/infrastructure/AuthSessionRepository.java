package com.jexis.jexis_backend.auth.infrastructure;

import com.jexis.jexis_backend.auth.application.dto.SessionResponse;
import com.jexis.jexis_backend.auth.domain.entities.AuthSession;
import com.jexis.jexis_backend.user.domain.enums.UserRole;
import java.time.Instant;
import java.util.Optional;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AuthSessionRepository extends JpaRepository<AuthSession, UUID> {
    interface PrincipalRow {
        UUID getUserId();
        String getName();
        String getEmail();
        Boolean getActivated();
        UserRole getRole();
        Instant getLastActiveAt();
        boolean getTotpVerified();
        boolean getEnrolled();
    }

    // Scalars avoid caching session/user entities in the request's OpenEntityManagerInView
    // before a later refresh transaction acquires its lock.
    @Query("""
            select u.id as userId, u.firstName as name, u.email as email,
                   u.isActivated as activated, role as role, s.lastActiveAt as lastActiveAt,
                   s.totpVerified as totpVerified,
                   exists (select 1 from UserTwoFactor f where f.userId = u.id) as enrolled
            from AuthSession s join s.user u left join u.roles role
            where s.id = :sessionId and u.id = :userId and u.isDeleted = false and u.suspended = false
              and s.revokedAt is null and s.expiresAt > :now
            """)
    List<PrincipalRow> findPrincipal(@Param("sessionId") UUID sessionId,
            @Param("userId") UUID userId, @Param("now") Instant now);

    @Query("""
            select s from AuthSession s join fetch s.user u
            where s.id = :sessionId and u.id = :userId and u.isDeleted = false and u.suspended = false
              and s.revokedAt is null and s.expiresAt > :now
            """)
    Optional<AuthSession> findActive(@Param("sessionId") UUID sessionId,
            @Param("userId") UUID userId, @Param("now") Instant now);

    @Query("""
            select new com.jexis.jexis_backend.auth.application.dto.SessionResponse(
                s.id, s.browser, s.operatingSystem, s.deviceType, s.createdAt, s.lastActiveAt,
                case when s.id = :currentId then true else false end)
            from AuthSession s
            where s.user.id = :userId and s.revokedAt is null and s.expiresAt > :now
            order by case when s.id = :currentId then 0 else 1 end,
                     coalesce(s.lastActiveAt, s.createdAt) desc, s.id
            """)
    List<SessionResponse> listActive(UUID userId, UUID currentId, Instant now);

    // Check the cutoff again in SQL so simultaneous requests only write once.
    @org.springframework.transaction.annotation.Transactional
    @Modifying
    @Query("""
            update AuthSession s set s.lastActiveAt = :now,
                s.browser = coalesce(s.browser, :browser),
                s.operatingSystem = coalesce(s.operatingSystem, :os),
                s.deviceType = coalesce(s.deviceType, :type)
            where s.id = :id and s.revokedAt is null and s.expiresAt > :now
              and (s.lastActiveAt is null or s.lastActiveAt <= :cutoff)
            """)
    void recordActivity(UUID id, Instant now, Instant cutoff, String browser, String os, String type);

    @Modifying
    @Query("update AuthSession s set s.revokedAt = :now where s.user.id = :userId and s.id <> :current and s.revokedAt is null")
    void revokeOthers(UUID userId, UUID current, Instant now);

    @Modifying
    @Query("update AuthSession s set s.revokedAt = :now where s.user.id = :userId and s.revokedAt is null")
    void revokeAll(@Param("userId") UUID userId, @Param("now") Instant now);
}
