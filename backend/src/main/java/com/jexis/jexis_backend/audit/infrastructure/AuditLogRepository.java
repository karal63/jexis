package com.jexis.jexis_backend.audit.infrastructure;

import com.jexis.jexis_backend.audit.domain.AuditLog;
import com.jexis.jexis_backend.audit.domain.AuditAction;
import java.time.Instant;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

public interface AuditLogRepository extends Repository<AuditLog, UUID> {
    AuditLog save(AuditLog event);

    @Query("""
            select e from AuditLog e
            where e.accountId = :accountId
              and (:actorId is null or e.actorId = :actorId)
              and (:resourceId is null or e.resourceId = :resourceId)
              and (:action is null or e.action = :action)
              and (:resourceType is null or e.resourceType = :resourceType)
              and (cast(:since as Instant) is null or e.createdAt >= :since)
              and (cast(:until as Instant) is null or e.createdAt < :until)
              and lower(e.actorName) like :actor escape '!'
              and lower(e.resourceName) like :resource escape '!'
            """)
    Page<AuditLog> history(UUID accountId, UUID actorId, UUID resourceId, AuditAction action,
            AuditLog.ResourceType resourceType, Instant since, Instant until,
            String actor, String resource, Pageable pageable);
}
