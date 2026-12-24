package com.jexis.jexis_backend.transaction.infrastructure;

import com.jexis.jexis_backend.transaction.domain.entities.Transaction;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionDirection;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionStatus;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionType;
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

public interface TransactionRepository extends JpaRepository<Transaction, UUID> {
    @Query("""
            SELECT t.id FROM Transaction t
            WHERE t.authorization.id = :authorizationId AND t.wallet.id = :walletId AND t.card.id = :cardId
              AND t.type = CARD_TRANSACTION AND t.status = COMPLETED AND t.direction = DEBIT
            ORDER BY t.createdAt, t.id
            """)
    List<UUID> findCaptureIds(@Param("authorizationId") UUID authorizationId,
                              @Param("walletId") UUID walletId, @Param("cardId") UUID cardId);

    interface DailyCardPurchases {
        LocalDate getDay();
        BigDecimal getAmount();
    }

    interface CashFlowByDirection {
        TransactionDirection getDirection();
        BigDecimal getAmount();
    }

    interface PendingTransferTotal {
        TransactionType getType();
        long getCount();
        BigDecimal getAmount();
    }

    @Query("""
            SELECT t.direction AS direction, sum(abs(cast(t.amount AS BigDecimal))) AS amount
            FROM Transaction t
            WHERE t.wallet.account.id = :accountId
              AND t.status = COMPLETED AND t.type <> CARD_AUTHORIZATION
              AND t.createdAt >= :start AND t.createdAt < :end
            GROUP BY t.direction
            """)
    List<CashFlowByDirection> summarizeCashFlow(
            @Param("accountId") UUID accountId,
            @Param("start") LocalDateTime start,
            @Param("end") LocalDateTime end);

    @Query("""
            SELECT t.type AS type, count(t) AS count, sum(abs(cast(t.amount AS BigDecimal))) AS amount
            FROM Transaction t
            WHERE t.wallet.account.id = :accountId
              AND t.status = PROCESSING AND t.type IN (INBOUND_TRANSFER, OUTBOUND_TRANSFER)
            GROUP BY t.type
            """)
    List<PendingTransferTotal> summarizePendingTransfers(@Param("accountId") UUID accountId);

    @Query("""
            SELECT t FROM Transaction t
            WHERE t.wallet.account.id = :accountId AND t.status = PROCESSING AND t.type = :type
            ORDER BY t.createdAt DESC, t.id ASC
            """)
    List<Transaction> findPendingTransfers(
            @Param("accountId") UUID accountId,
            @Param("type") TransactionType type,
            Pageable pageable);

    @Query("""
            SELECT cast(t.createdAt AS LocalDate) AS day, sum(abs(cast(t.amount AS BigDecimal))) AS amount
            FROM Transaction t
            WHERE t.wallet.account.id = :accountId
              AND t.type = CARD_TRANSACTION AND t.status = COMPLETED AND t.direction = DEBIT
              AND t.createdAt >= :start AND t.createdAt < :end
            GROUP BY cast(t.createdAt AS LocalDate)
            """)
    List<DailyCardPurchases> summarizeDailyCardPurchases(
            @Param("accountId") UUID accountId,
            @Param("start") LocalDateTime start,
            @Param("end") LocalDateTime end);

    @Query("""
            SELECT cast(coalesce(t.stripeCreatedAt, t.createdAt) AS LocalDate) AS day,
                   sum(abs(cast(t.amount AS BigDecimal))) AS amount
            FROM Transaction t
            WHERE t.card.id IN :cardIds AND lower(t.currency) = lower(:currency)
              AND t.type = CARD_TRANSACTION AND t.status = COMPLETED AND t.direction = DEBIT
              AND coalesce(t.stripeCreatedAt, t.createdAt) BETWEEN :start AND :now
            GROUP BY cast(coalesce(t.stripeCreatedAt, t.createdAt) AS LocalDate)
            """)
    List<DailyCardPurchases> summarizeCardLimitPurchases(
            @Param("cardIds") Set<UUID> cardIds,
            @Param("currency") String currency,
            @Param("start") LocalDateTime start,
            @Param("now") LocalDateTime now);

    @Query("""
            SELECT t FROM Transaction t
            WHERE t.wallet.account.id = :accountId
              AND t.type = OUTBOUND_TRANSFER AND t.status IN (FAILED, RETURNED)
              AND t.createdAt >= :start AND t.createdAt <= :end
            ORDER BY t.createdAt DESC, t.id ASC
            """)
    List<Transaction> findRecentTransferIssues(
            @Param("accountId") UUID accountId,
            @Param("start") LocalDateTime start,
            @Param("end") LocalDateTime end,
            Pageable pageable);

    List<Transaction> findByWalletId(UUID walletId);
    List<Transaction> findByCardId(UUID cardId);
    Optional<Transaction> findByStripeObjectId(String stripeObjectId);
    Optional<Transaction> findFirstByStripeTransactionIdAndWalletAccountConnectAccountIdAndType(
            String stripeTransactionId, String connectAccountId, TransactionType type);
    Optional<Transaction> findByIdAndWalletAccountId(UUID id, UUID accountId);

    String TRANSACTION_FILTERS = """
            (
                :search IS NULL
                OR lower(CAST(t.id AS string)) LIKE concat('%', lower(CAST(:search AS text)), '%')
                OR lower(t.bankName) LIKE concat('%', lower(CAST(:search AS text)), '%')
                OR lower(t.bankAccountLast4) LIKE concat('%', lower(CAST(:search AS text)), '%')
                OR lower(t.routingNumber) LIKE concat('%', lower(CAST(:search AS text)), '%')
                OR lower(t.merchantName) LIKE concat('%', lower(CAST(:search AS text)), '%')
                OR lower(t.merchantCategory) LIKE concat('%', lower(CAST(:search AS text)), '%')
                OR lower(t.merchantCity) LIKE concat('%', lower(CAST(:search AS text)), '%')
                OR lower(t.merchantCountry) LIKE concat('%', lower(CAST(:search AS text)), '%')
            )
            AND (:type IS NULL OR t.type = :type)
            AND (:status IS NULL OR t.status = :status)
            AND (:direction IS NULL OR t.direction = :direction)
            """;

    @Query("""
            SELECT t FROM Transaction t
            WHERE (:accountId IS NULL OR t.wallet.account.id = :accountId)
              AND (:recordId IS NULL OR t.id = :recordId)
              AND (:walletId IS NULL OR t.wallet.id = :walletId)
              AND (:cardId IS NULL OR t.card.id = :cardId)
              AND (:authorizationId IS NULL OR t.authorization.id = :authorizationId)
              AND (:search IS NULL
                  OR lower(cast(t.id as string)) LIKE concat('%', cast(:search as string), '%') escape '!'
                  OR lower(t.stripeObjectId) LIKE concat('%', cast(:search as string), '%') escape '!'
                  OR lower(t.stripeTransactionId) LIKE concat('%', cast(:search as string), '%') escape '!'
                  OR lower(t.bankName) LIKE concat('%', cast(:search as string), '%') escape '!'
                  OR lower(t.bankAccountLast4) LIKE concat('%', cast(:search as string), '%') escape '!'
                  OR lower(t.merchantName) LIKE concat('%', cast(:search as string), '%') escape '!'
                  OR lower(t.merchantCategory) LIKE concat('%', cast(:search as string), '%') escape '!'
                  OR lower(t.merchantCity) LIKE concat('%', cast(:search as string), '%') escape '!'
                  OR lower(t.merchantCountry) LIKE concat('%', cast(:search as string), '%') escape '!')
              AND (:type IS NULL OR t.type = :type)
              AND (:status IS NULL OR t.status = :status)
              AND (:direction IS NULL OR t.direction = :direction)
            """)
    Page<Transaction> findTransactionsWithFilters(
            Pageable pageable,
            @Param("accountId") UUID accountId,
            @Param("recordId") UUID recordId,
            @Param("walletId") UUID walletId,
            @Param("cardId") UUID cardId,
            @Param("authorizationId") UUID authorizationId,
            @Param("search") String search,
            @Param("type") TransactionType type,
            @Param("status") TransactionStatus status,
            @Param("direction") TransactionDirection direction);

    @Query("""
            SELECT t FROM Transaction t
            WHERE t.wallet.account.id = :accountId
            AND (CAST(:walletId AS uuid) IS NULL OR t.wallet.id = :walletId)
            AND
            """ + TRANSACTION_FILTERS)
    Page<Transaction> findAccountTransactionsWithFilters(
            Pageable pageable,
            @Param("accountId") UUID accountId,
            @Param("walletId") UUID walletId,
            @Param("search") String search,
            @Param("type") TransactionType type,
            @Param("status") TransactionStatus status,
            @Param("direction") TransactionDirection direction);

    @Query("""
            SELECT t FROM Transaction t
            WHERE t.wallet.id = :walletId
              AND (
                :search IS NULL
                OR lower(CAST(t.id AS string)) LIKE concat('%', lower(CAST(:search AS text)), '%')
                OR lower(t.bankName) LIKE concat('%', lower(CAST(:search AS text)), '%')
                OR lower(t.bankAccountLast4) LIKE concat('%', lower(CAST(:search AS text)), '%')
                OR lower(t.routingNumber) LIKE concat('%', lower(CAST(:search AS text)), '%')
                OR lower(t.merchantName) LIKE concat('%', lower(CAST(:search AS text)), '%')
                OR lower(t.merchantCategory) LIKE concat('%', lower(CAST(:search AS text)), '%')
                OR lower(t.merchantCity) LIKE concat('%', lower(CAST(:search AS text)), '%')
                OR lower(t.merchantCountry) LIKE concat('%', lower(CAST(:search AS text)), '%')
              )
            AND (:type IS NULL OR t.type = :type)
            AND (:status IS NULL OR t.status = :status)
            AND (:direction IS NULL OR t.direction = :direction)
            """)
    Page<Transaction> findWalletTransactionsWithFilters(
            Pageable pageable,
            @Param("walletId") UUID walletId,
            @Param("search") String search,
            @Param("type") TransactionType type,
            @Param("status") TransactionStatus status,
            @Param("direction") TransactionDirection direction);

    @Query("""
            SELECT t FROM Transaction t
            WHERE t.card.id = :cardId
              AND (
                :search IS NULL
                OR lower(CAST(t.id AS string)) LIKE concat('%', lower(CAST(:search AS text)), '%')
                OR lower(t.bankName) LIKE concat('%', lower(CAST(:search AS text)), '%')
                OR lower(t.bankAccountLast4) LIKE concat('%', lower(CAST(:search AS text)), '%')
                OR lower(t.routingNumber) LIKE concat('%', lower(CAST(:search AS text)), '%')
                OR lower(t.merchantName) LIKE concat('%', lower(CAST(:search AS text)), '%')
                OR lower(t.merchantCategory) LIKE concat('%', lower(CAST(:search AS text)), '%')
                OR lower(t.merchantCity) LIKE concat('%', lower(CAST(:search AS text)), '%')
                OR lower(t.merchantCountry) LIKE concat('%', lower(CAST(:search AS text)), '%')
              )
            AND (:type IS NULL OR t.type = :type)
            AND (:status IS NULL OR t.status = :status)
            AND (:direction IS NULL OR t.direction = :direction)
            """)
    Page<Transaction> findCardTransactionsWithFilters(
            Pageable pageable,
            @Param("cardId") UUID cardId,
            @Param("search") String search,
            @Param("type") TransactionType type,
            @Param("status") TransactionStatus status,
            @Param("direction") TransactionDirection direction);

    @Query("""
            SELECT t FROM Transaction t
            WHERE t.card.user.id = :userId
                  AND t.wallet.account.id = :accountId
                  AND t.card.treasuryAccount.account.id = :accountId
              AND (
                :search IS NULL
                OR lower(CAST(t.id AS string)) LIKE concat('%', lower(CAST(:search AS text)), '%')
                OR lower(t.bankName) LIKE concat('%', lower(CAST(:search AS text)), '%')
                OR lower(t.bankAccountLast4) LIKE concat('%', lower(CAST(:search AS text)), '%')
                OR lower(t.routingNumber) LIKE concat('%', lower(CAST(:search AS text)), '%')
                OR lower(t.merchantName) LIKE concat('%', lower(CAST(:search AS text)), '%')
                OR lower(t.merchantCategory) LIKE concat('%', lower(CAST(:search AS text)), '%')
                OR lower(t.merchantCity) LIKE concat('%', lower(CAST(:search AS text)), '%')
                OR lower(t.merchantCountry) LIKE concat('%', lower(CAST(:search AS text)), '%')
              )
            AND (:type IS NULL OR t.type = :type)
            AND (:status IS NULL OR t.status = :status)
            AND (:direction IS NULL OR t.direction = :direction)
            """)
    Page<Transaction> findMemberTransactionsWithFilters(
            Pageable pageable,
            @Param("accountId") UUID accountId,
            @Param("userId") UUID userId,
            @Param("search") String search,
            @Param("type") TransactionType type,
            @Param("status") TransactionStatus status,
            @Param("direction") TransactionDirection direction);
}
