package com.jexis.jexis_backend.audit.infrastructure;

import com.jexis.jexis_backend.audit.domain.AuditLog;
import com.jexis.jexis_backend.audit.domain.AuditAction;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

public interface AuditLogRepository extends Repository<AuditLog, UUID> {
    Page<AuditLog> findByAccountId(UUID accountId, Pageable pageable);

    AuditLog save(AuditLog event);

    boolean existsByAccountIdAndResourceTypeAndResourceIdAndAction(UUID accountId,
            AuditLog.ResourceType resourceType, UUID resourceId, AuditAction action);

    interface RequestLink {
        UUID getTransactionId();
        UUID getRequestId();
    }

    // Webhooks can commit before Stripe returns the ID to the initiating request.
    @Query("""
            select t.id as transactionId, c.id as requestId
            from Transaction t join OutboundTransferCommand c
                on t.stripeObjectId = c.stripeTransferId and t.wallet.id = c.walletId
            where t.wallet.account.id = :accountId and t.id in :ids
            """)
    List<RequestLink> requestLinks(UUID accountId, List<UUID> ids);

    @Query("""
            select e from AuditLog e
            where e.accountId = :accountId
              and (:actorType is null or e.actorType = :actorType)
              and (:actorId is null or e.actorId = :actorId)
              and (:resourceId is null or e.resourceId = :resourceId)
              and (:action is null or e.action = :action)
              and (:resourceType is null or e.resourceType = :resourceType)
              and (cast(:since as Instant) is null or e.createdAt >= :since)
              and (cast(:until as Instant) is null or e.createdAt < :until)
              and lower(e.actorName) like :actor escape '!'
              and lower(e.resourceName) like :resource escape '!'
            """)
    Page<AuditLog> history(UUID accountId, UUID actorId, AuditLog.ActorType actorType, UUID resourceId, AuditAction action,
            AuditLog.ResourceType resourceType, Instant since, Instant until,
            String actor, String resource, Pageable pageable);
}
