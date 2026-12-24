package com.jexis.jexis_backend.wallet.infrastructure;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Slice;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.jexis.jexis_backend.wallet.domain.entities.Wallet;

public interface WalletRepository extends JpaRepository<Wallet, UUID> {
    interface FundingWallet {
        String getFinancialId();
        String getConnectId();
    }

    @Query("""
            SELECT w.stripeFinancialAccountId AS financialId, w.account.connectAccountId AS connectId
            FROM Wallet w WHERE w.isDeleted = false AND w.account.isDeleted = false ORDER BY w.id
            """)
    Slice<FundingWallet> findFundingWallets(Pageable pageable);

    interface OverviewWalletBalance {
        UUID getId();
        String getName();
        String getCurrency();
        Long getAvailableBalance();
        BigDecimal getAccountBalance();
    }

    @Query("""
            SELECT w.id AS id, w.name AS name, w.currency AS currency, w.availableBalance AS availableBalance,
                   sum(cast(w.availableBalance AS BigDecimal)) OVER () AS accountBalance
            FROM Wallet w
            WHERE w.account.id = :accountId AND w.isDeleted = false
            ORDER BY w.availableBalance DESC, w.name ASC, w.id ASC
            """)
    List<OverviewWalletBalance> findOverviewBalances(@Param("accountId") UUID accountId);

    long countByAccountIdAndIsDeletedFalse(UUID accountId);

    List<Wallet> findAllByAccountIdAndIsDeletedFalse(UUID accountId);

    Optional<Wallet> findByIdAndIsDeletedFalse(UUID accountId);

    Optional<Wallet> findByStripeFinancialAccountIdAndIsDeletedFalse(String stripeFinancialAccountId);

    @Query("""
            SELECT w FROM Wallet w
            WHERE (:accountId IS NULL OR w.account.id = :accountId)
              AND (:recordId IS NULL OR w.id = :recordId)
              AND (:search IS NULL
                  OR lower(cast(w.id as string)) LIKE concat('%', cast(:search as string), '%') escape '!'
                  OR lower(w.name) LIKE concat('%', cast(:search as string), '%') escape '!'
                  OR lower(w.stripeFinancialAccountId) LIKE concat('%', cast(:search as string), '%') escape '!')
            """)
    Page<Wallet> findWalletsWithFilters(Pageable pageable,
            @Param("accountId") UUID accountId,
            @Param("recordId") UUID recordId,
            @Param("search") String search);

    @Query("""
            SELECT w FROM Wallet w
            WHERE w.account.id = :accountId
              AND w.isDeleted = false
              AND (
                :search IS NULL
                OR lower(CAST(w.id AS string)) LIKE concat('%', lower(CAST(:search AS text)), '%')
                OR lower(w.name) LIKE concat('%', lower(CAST(:search AS text)), '%')
              )
            """)
    Page<Wallet> findAccountWalletsWithFilters(Pageable pageable, @Param("accountId") UUID accountId, @Param("search") String search);
}
