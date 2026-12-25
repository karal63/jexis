package com.jexis.jexis_backend.subscription.infrastructure;

import com.jexis.jexis_backend.subscription.domain.entities.SubscriptionEntitlement;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import org.springframework.data.jpa.repository.Query;

@Repository
public interface SubscriptionEntitlementRepository extends JpaRepository<SubscriptionEntitlement, UUID> {
    @Query(value = "select 1 from subscriptions where id = :id for update", nativeQuery = true)
    Integer lockParent(UUID id);

    List<SubscriptionEntitlement> findBySubscriptionId(UUID subscriptionId);

    Optional<SubscriptionEntitlement> findBySubscriptionIdAndEntitlementId(UUID subscriptionId, UUID entitlementId);
}
