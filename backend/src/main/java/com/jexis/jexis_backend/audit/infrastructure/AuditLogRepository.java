package com.jexis.jexis_backend.audit.infrastructure;

import com.jexis.jexis_backend.audit.domain.AuditLog;
import java.util.UUID;
import org.springframework.data.repository.Repository;

public interface AuditLogRepository extends Repository<AuditLog, UUID> {
    AuditLog save(AuditLog event);
}
