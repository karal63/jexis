package com.jexis.jexis_backend.dispute.infrastructure;

import jakarta.persistence.EntityManager;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class DisputeTransactionLock {
    private final EntityManager entityManager;

    public void acquire(UUID transactionId) {
        entityManager.createNativeQuery("SELECT pg_advisory_xact_lock(hashtext('issuing-dispute:' || ?1))")
                .setParameter(1, transactionId.toString())
                .getSingleResult();
    }
}
