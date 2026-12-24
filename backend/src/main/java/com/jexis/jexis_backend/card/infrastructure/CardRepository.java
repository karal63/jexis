package com.jexis.jexis_backend.card.infrastructure;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.jexis.jexis_backend.card.domain.entities.Card;
import com.jexis.jexis_backend.card.domain.enums.CardStatus;

public interface CardRepository extends JpaRepository<Card, UUID> {
    @Query("select c.cardHolder.account.id from Card c where c.id = :id")
    Optional<UUID> findAccountId(@Param("id") UUID id);

    @Query("""
            select c.id from Card c where c.replacementCard.id = :cardId
              and c.treasuryAccount.account.id = :accountId and c.cardHolder.account.id = :accountId
            """)
    Optional<UUID> findPredecessorId(@Param("accountId") UUID accountId, @Param("cardId") UUID cardId);

    // Pending replacements retain their slot until the replacement is persisted.
    @Query("""
            select count(c) from Card c where c.cardHolder.account.id = :accountId
              and (c.replacementPending = true or
                   (c.isDeleted = false and c.status in :statuses))
            """)
    long countResourceUsage(@Param("accountId") UUID accountId,
                            @Param("statuses") List<CardStatus> statuses);
    List<Card> findByCardHolderAccountIdAndIsDeletedFalse(UUID accountId);

    List<Card> findByUserIdAndCardHolderAccountIdAndIsDeletedFalse(UUID userId, UUID accountId);

    Optional<Card> findByIdAndIsDeletedFalse(UUID id);

    Optional<Card> findByStripeCardIdAndIsDeletedFalse(String stripeCardId);

    Optional<Card> findByStripeCardId(String stripeCardId);

    List<Card> findAllByTreasuryAccountIdAndIsDeletedFalse(UUID treasuryAccountId);

    @Query("""
            SELECT c FROM Card c
            WHERE (:accountId IS NULL OR c.treasuryAccount.account.id = :accountId)
              AND (:recordId IS NULL OR c.id = :recordId)
              AND (:walletId IS NULL OR c.treasuryAccount.id = :walletId)
              AND (:cardHolderId IS NULL OR c.cardHolder.id = :cardHolderId)
              AND (:search IS NULL
                  OR lower(cast(c.id as string)) LIKE concat('%', cast(:search as string), '%') escape '!'
                  OR lower(c.last4) LIKE concat('%', cast(:search as string), '%') escape '!'
                  OR lower(c.stripeCardId) LIKE concat('%', cast(:search as string), '%') escape '!'
                  OR lower(c.cardHolder.name) LIKE concat('%', cast(:search as string), '%') escape '!')
              AND (:status IS NULL OR c.status = :status)
              AND (:brand IS NULL OR lower(c.brand) = lower(CAST(:brand AS text)))
              AND (:type IS NULL OR lower(c.type) = lower(CAST(:type AS text)))
            """)
    Page<Card> findCardsWithFilters(
            Pageable pageable,
            @Param("accountId") UUID accountId,
            @Param("recordId") UUID recordId,
            @Param("walletId") UUID walletId,
            @Param("cardHolderId") UUID cardHolderId,
            @Param("search") String search,
            @Param("status") CardStatus status,
            @Param("brand") String brand,
            @Param("type") String type);

    @Query("""
                SELECT c FROM Card c
                WHERE c.isDeleted = false
                  AND c.treasuryAccount.id = :walletId
                  AND (
                      :search IS NULL 
                      OR lower(c.last4) LIKE concat('%', CAST(:search AS text), '%')
                      OR lower(c.cardHolder.name) LIKE concat('%', CAST(:search AS text), '%')
                  )
                  AND (:status IS NULL OR c.status = :status)
                  AND (:brand IS NULL OR lower(c.brand) = lower(CAST(:brand AS text)))
                  AND (:type IS NULL OR lower(c.type) = lower(CAST(:type AS text)))
            """)
    Page<Card> findWalletCardsWithFilters(
            Pageable pageable,
            @Param("walletId") UUID walletId,
            @Param("search") String search,
            @Param("status") CardStatus status,
            @Param("brand") String brand,
            @Param("type") String type);

    @Query("""
                SELECT c FROM Card c
                WHERE c.isDeleted = false
                  AND (CAST(:userId AS uuid) IS NULL OR c.user.id = :userId)
                  AND c.treasuryAccount.account.id = :accountId AND c.cardHolder.account.id = :accountId
                  AND (CAST(:walletId AS uuid) IS NULL OR c.treasuryAccount.id = :walletId)
                  AND (CAST(:cardholderId AS uuid) IS NULL OR c.cardHolder.id = :cardholderId)
                  AND (
                      :search IS NULL
                      OR lower(c.last4) LIKE concat('%', CAST(:search AS text), '%')
                      OR lower(c.cardHolder.name) LIKE concat('%', CAST(:search AS text), '%')
                      OR lower(concat(c.cardHolder.user.firstName, ' ', c.cardHolder.user.lastName))
                          LIKE concat('%', CAST(:search AS text), '%')
                  )
                  AND (:status IS NULL OR c.status = :status)
                  AND (:brand IS NULL OR lower(c.brand) = lower(CAST(:brand AS text)))
                  AND (:type IS NULL OR lower(c.type) = lower(CAST(:type AS text)))
            """)
    Page<Card> findAccountCardsWithFilters(
            Pageable pageable,
            @Param("accountId") UUID accountId,
            @Param("userId") UUID userId,
            @Param("walletId") UUID walletId,
            @Param("cardholderId") UUID cardholderId,
            @Param("search") String search,
            @Param("status") CardStatus status,
            @Param("brand") String brand,
            @Param("type") String type);
}
