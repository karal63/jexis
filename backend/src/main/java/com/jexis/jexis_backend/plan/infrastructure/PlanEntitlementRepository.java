package com.jexis.jexis_backend.plan.infrastructure;

import com.jexis.jexis_backend.entitlement.domain.entities.Entitlement;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import org.springframework.data.jpa.repository.Query;
import com.jexis.jexis_backend.plan.domain.entities.PlanEntitlement;

@Repository
public interface PlanEntitlementRepository extends JpaRepository<PlanEntitlement, UUID> {
    @Query(value = "select 1 from plans where id = :id for update", nativeQuery = true)
    Integer lockParent(UUID id);

    interface CatalogAssignment {
        UUID getPlanId();
        Entitlement getDefinition();
        String getLimitValue();
    }

    @Query("""
            select p.plan.id as planId, e as definition, p.value as limitValue
            from PlanEntitlement p join p.entitlement e
            where p.plan.id in :planIds and e.showInCatalog = true
            """)
    List<CatalogAssignment> findCatalogAssignments(List<UUID> planIds);

    List<PlanEntitlement> findByPlanId(UUID planId);
    Optional<PlanEntitlement> findByPlanIdAndEntitlementId(UUID planId, UUID entitlementId);
}
