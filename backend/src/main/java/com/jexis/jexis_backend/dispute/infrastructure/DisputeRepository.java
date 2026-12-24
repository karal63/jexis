package com.jexis.jexis_backend.dispute.infrastructure;

import com.jexis.jexis_backend.dispute.domain.entities.Dispute;
import com.jexis.jexis_backend.dispute.application.dto.DisputeReason;
import com.jexis.jexis_backend.dispute.domain.enums.DisputeStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
import java.util.UUID;

public interface DisputeRepository extends JpaRepository<Dispute, UUID> {
    Optional<Dispute> findByStripeDisputeId(String stripeDisputeId);
    Optional<Dispute> findByTransactionId(UUID transactionId);

    @Query("""
            SELECT d FROM Dispute d
            WHERE (:accountId IS NULL OR d.wallet.account.id = :accountId)
              AND (:recordId IS NULL OR d.id = :recordId)
              AND (:walletId IS NULL OR d.wallet.id = :walletId)
              AND (:transactionId IS NULL OR d.transaction.id = :transactionId)
              AND (:search IS NULL
                  OR lower(cast(d.id as string)) LIKE concat('%', cast(:search as string), '%') escape '!'
                  OR lower(d.stripeDisputeId) LIKE concat('%', cast(:search as string), '%') escape '!'
                  OR lower(d.transaction.merchantName) LIKE concat('%', cast(:search as string), '%') escape '!')
              AND (:reason IS NULL OR d.reason = :reason)
              AND (:status IS NULL OR d.status = :status)
            """)
    Page<Dispute> findDisputesWithFilters(
            Pageable pageable,
            @Param("accountId") UUID accountId,
            @Param("recordId") UUID recordId,
            @Param("walletId") UUID walletId,
            @Param("transactionId") UUID transactionId,
            @Param("search") String search,
            @Param("reason") DisputeReason reason,
            @Param("status") DisputeStatus status);

    @Query("""
                    SELECT d FROM Dispute d
                    WHERE (:cardId IS NULL OR d.transaction.card.id = :cardId)
                      AND (
                          :search IS NULL
                          OR lower(cast(d.id as text)) LIKE concat('%', lower(cast(:search as text)), '%')
                      )
                      AND (:reason IS NULL OR d.reason = :reason)
                      AND (:status IS NULL OR d.status = :status)
                    """)
    Page<Dispute> findCardDisputesWithFilters(
            Pageable pageable,
            @Param("cardId") UUID cardId,
            @Param("search") String search,
            @Param("reason") DisputeReason reason,
            @Param("status") DisputeStatus status);

    @Query("""
                    SELECT d FROM Dispute d
                    WHERE d.transaction.card.user.id = :userId
                  AND d.wallet.account.id = :accountId
                  AND d.transaction.wallet.account.id = :accountId
                  AND d.transaction.card.treasuryAccount.account.id = :accountId
                      AND (
                          :search IS NULL
                          OR lower(cast(d.id as text)) LIKE concat('%', lower(cast(:search as text)), '%')
                      )
                      AND (:reason IS NULL OR d.reason = :reason)
                      AND (:status IS NULL OR d.status = :status)
                    """)
    Page<Dispute> findMemberDisputesWithFilters(
            Pageable pageable,
            @Param("accountId") UUID accountId,
            @Param("userId") UUID userId,
            @Param("search") String search,
            @Param("reason") DisputeReason reason,
            @Param("status") DisputeStatus status);
}
