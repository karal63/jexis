package com.jexis.jexis_backend.authorization.infrastructure;

import com.jexis.jexis_backend.authorization.domain.entities.Authorization;
import com.jexis.jexis_backend.authorization.domain.enums.AuthorizationStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

public interface AuthorizationRepository extends JpaRepository<Authorization, UUID> {
    interface CardLimitHold {
        LocalDate getDay();
        BigDecimal getAmount();
    }

    List<Authorization> findByWalletId(UUID walletId);
    Optional<Authorization> findFirstByStripeAuthorizationIdOrderByCreatedAtAscIdAsc(String stripeAuthorizationId);
    boolean existsByStripeAuthorizationId(String stripeAuthorizationId);

    // Stripe can deliver the creation event more than once. Subsequent updates target the original row.
    @Query("""
            SELECT cast(coalesce(a.stripeCreatedAt, a.createdAt) AS LocalDate) AS day,
                   cast(a.amount AS BigDecimal) - coalesce(sum(abs(cast(t.amount AS BigDecimal))), 0) AS amount
            FROM Authorization a
            LEFT JOIN Transaction t ON t.authorization.id = a.id AND t.card.id = a.card.id
              AND lower(t.currency) = lower(a.currency)
              AND t.type = CARD_TRANSACTION AND t.status = COMPLETED AND t.direction = DEBIT
              AND coalesce(t.stripeCreatedAt, t.createdAt) <= :now
            WHERE a.card.id IN :cardIds AND lower(a.currency) = lower(:currency)
              AND a.approved = true AND a.status = PENDING
              AND coalesce(a.stripeCreatedAt, a.createdAt) BETWEEN :start AND :now
              AND NOT EXISTS (
                  SELECT 1 FROM Authorization original
                  WHERE original.stripeAuthorizationId = a.stripeAuthorizationId
                    AND (original.createdAt < a.createdAt
                         OR (original.createdAt = a.createdAt AND original.id < a.id))
              )
            GROUP BY a.id, a.amount, cast(coalesce(a.stripeCreatedAt, a.createdAt) AS LocalDate)
            """)
    List<CardLimitHold> findCardLimitHolds(
            @Param("cardIds") Set<UUID> cardIds,
            @Param("currency") String currency,
            @Param("start") LocalDateTime start,
            @Param("now") LocalDateTime now);

    @Query("""
            SELECT a FROM Authorization a
            WHERE (:accountId IS NULL OR a.wallet.account.id = :accountId)
              AND (:recordId IS NULL OR a.id = :recordId)
              AND (:walletId IS NULL OR a.wallet.id = :walletId)
              AND (:cardId IS NULL OR a.card.id = :cardId)
              AND (:search IS NULL
                  OR lower(cast(a.id as string)) LIKE concat('%', cast(:search as string), '%') escape '!'
                  OR lower(a.stripeAuthorizationId) LIKE concat('%', cast(:search as string), '%') escape '!'
                  OR lower(a.merchantName) LIKE concat('%', cast(:search as string), '%') escape '!'
                  OR lower(a.merchantCategory) LIKE concat('%', cast(:search as string), '%') escape '!'
                  OR lower(a.merchantCity) LIKE concat('%', cast(:search as string), '%') escape '!'
                  OR lower(a.merchantCountry) LIKE concat('%', cast(:search as string), '%') escape '!'
                  OR lower(a.card.last4) LIKE concat('%', cast(:search as string), '%') escape '!')
              AND (:approved IS NULL OR a.approved = :approved)
              AND (:status IS NULL OR a.status = :status)
            """)
    Page<Authorization> findAuthorizationsWithFilters(
            Pageable pageable,
            @Param("accountId") UUID accountId,
            @Param("recordId") UUID recordId,
            @Param("walletId") UUID walletId,
            @Param("cardId") UUID cardId,
            @Param("search") String search,
            @Param("approved") Boolean approved,
            @Param("status") AuthorizationStatus status
    );

    @Query("""
            SELECT a FROM Authorization a 
                WHERE a.wallet.id = :walletId AND (
                    :search IS NULL 
                    OR lower(a.merchantCategory) LIKE concat('%', CAST(:search AS text), '%') 
                    OR lower(a.merchantName) LIKE concat('%', CAST(:search AS text), '%')
                    OR lower(a.merchantCity) LIKE concat('%', CAST(:search AS text), '%')
                    OR lower(a.merchantCountry) LIKE concat('%', CAST(:search AS text), '%')
                )
                AND (:approved IS NULL OR a.approved = :approved)
                AND (:status IS NULL OR a.status = :status)
            """)
    Page<Authorization> findWalletAuthorizationsWithFilters(
            @Param("walletId") UUID walletId,
            Pageable pageable,
            @Param("search") String search,
            @Param("approved") Boolean approved,
            @Param("status") AuthorizationStatus status);

    @Query("""
            SELECT a FROM Authorization a
                WHERE a.wallet.account.id = :accountId
                  AND a.card.treasuryAccount.account.id = :accountId
                  AND a.card.cardHolder.account.id = :accountId
                AND (
                    :search IS NULL
                    OR lower(a.merchantName) LIKE concat('%', CAST(:search AS text), '%')
                    OR lower(a.card.cardHolder.name) LIKE concat('%', CAST(:search AS text), '%')
                    OR a.card.last4 LIKE concat('%', CAST(:search AS text), '%')
                )
                AND (:approved IS NULL OR a.approved = :approved)
                AND (:status IS NULL OR a.status = :status)
            """)
    Page<Authorization> findAccountAuthorizationsWithFilters(
            @Param("accountId") UUID accountId,
            Pageable pageable,
            @Param("search") String search,
            @Param("approved") Boolean approved,
            @Param("status") AuthorizationStatus status);

    @Query("""
            SELECT a FROM Authorization a
                WHERE a.card.user.id = :userId
                  AND a.wallet.account.id = :accountId
                  AND a.card.treasuryAccount.account.id = :accountId
                AND (
                    :search IS NULL
                    OR lower(a.merchantCategory) LIKE concat('%', CAST(:search AS text), '%')
                    OR lower(a.merchantName) LIKE concat('%', CAST(:search AS text), '%')
                    OR lower(a.merchantCity) LIKE concat('%', CAST(:search AS text), '%')
                    OR lower(a.merchantCountry) LIKE concat('%', CAST(:search AS text), '%')
                )
                AND (:approved IS NULL OR a.approved = :approved)
                AND (:status IS NULL OR a.status = :status)
            """)
    Page<Authorization> findMemberAuthorizationsWithFilters(
            @Param("accountId") UUID accountId,
            @Param("userId") UUID userId,
            Pageable pageable,
            @Param("search") String search,
            @Param("approved") Boolean approved,
            @Param("status") AuthorizationStatus status);

    @Query("""
            SELECT a FROM Authorization a
                WHERE a.card.id = :cardId AND a.wallet.account.id = :accountId
                AND (
                    :search IS NULL
                    OR lower(a.merchantCategory) LIKE concat('%', CAST(:search AS text), '%')
                    OR lower(a.merchantName) LIKE concat('%', CAST(:search AS text), '%')
                    OR lower(a.merchantCity) LIKE concat('%', CAST(:search AS text), '%')
                    OR lower(a.merchantCountry) LIKE concat('%', CAST(:search AS text), '%')
                )
                AND (:approved IS NULL OR a.approved = :approved)
                AND (:status IS NULL OR a.status = :status)
            """)
    Page<Authorization> findCardAuthorizationsWithFilters(
            @Param("accountId") UUID accountId,
            @Param("cardId") UUID cardId,
            Pageable pageable,
            @Param("search") String search,
            @Param("approved") Boolean approved,
            @Param("status") AuthorizationStatus status);
}
