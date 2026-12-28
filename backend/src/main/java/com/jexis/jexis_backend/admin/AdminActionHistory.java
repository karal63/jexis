package com.jexis.jexis_backend.admin;

import java.time.Instant;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.repository.Repository;

interface AdminActionHistory extends Repository<AdminAuditEvent, UUID> {
    record Entry(UUID id, UUID requestId, UUID actorId, UUID targetId, String action, String operatorReason,
                 String outcome, String reason, Instant createdAt) {}

    Page<Entry> findByTargetIdAndOperatorReasonIsNotNullAndOutcomeNotAndActionNot(
            UUID targetId, String excludedOutcome, String excludedAction, Pageable pageable);
}
