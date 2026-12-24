package com.jexis.jexis_backend.subscription.infrastructure;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.stereotype.Repository;
import org.springframework.data.repository.query.Param;
import com.jexis.jexis_backend.subscription.domain.enums.SubscriptionStatus;
import com.jexis.jexis_backend.subscription.domain.entities.Subscription;

@Repository
public interface SubscriptionRepository extends JpaRepository<Subscription, UUID> {
    @Query("select s from Subscription s where s.account.id = :accountId and (:recordId is null or s.id = :recordId)")
    Page<Subscription> findForAdmin(UUID accountId, UUID recordId, Pageable pageable);

    @Query("""
            select s from Subscription s where s.account.id = :accountId
              and s.currentPeriodStart <= :now and (s.currentPeriodEnd is null or s.currentPeriodEnd > :now)
              and s.status in :statuses
            order by s.currentPeriodStart desc, s.id desc
            """)
    List<Subscription> findEligibleForResourceLimits(
            @Param("accountId") UUID accountId,
            @Param("now") LocalDateTime now,
            @Param("statuses")
            List<SubscriptionStatus> statuses);
    List<Subscription> findByAccountIdAndStripeSubscriptionIdIsNullAndStatus(UUID accountId, SubscriptionStatus status);

    @Query("""
            select s from Subscription s
            where s.account.id = :accountId
              and s.stripeSubscriptionId is not null
              and s.status not in (SubscriptionStatus.CANCELED, SubscriptionStatus.INCOMPLETE_EXPIRED)
            order by s.createdAt asc, s.id asc
            """)
    List<Subscription> findNonTerminalPaidSubscriptions(@Param("accountId") UUID accountId);

    Optional<Subscription> findByStripeSubscriptionId(String stripeSubscriptionId);

    @Modifying
    @Query("update Subscription s set s.stripePaymentMethodId = :paymentMethodId where s.id = :id")
    void updateStripePaymentMethodId(@Param("id") UUID id, @Param("paymentMethodId") String paymentMethodId);

    @Query("""
            select s from Subscription s
            where s.user.id = :userId and exists (
                select 1 from Member m
                where m.account = s.account and m.user.id = :userId and m.role = Role.OWNER
            )
            """)
    Page<Subscription> findByBillingUserAndAccountOwner(@Param("userId") UUID userId, Pageable pageable);

    @Query("""
                SELECT s
                FROM Subscription s
                WHERE s.account.id = :accountId
                  AND s.currentPeriodStart <= :now
                  AND (s.currentPeriodEnd is null or s.currentPeriodEnd > :now)
                  AND s.status NOT IN (SubscriptionStatus.CANCELED, SubscriptionStatus.INCOMPLETE, SubscriptionStatus.INCOMPLETE_EXPIRED)
            """)
    Optional<Subscription> findActiveSubscription(
            UUID accountId,
            LocalDateTime now
    );
}
