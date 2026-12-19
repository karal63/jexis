package com.jexis.jexis_backend.audit.application;

import com.jexis.jexis_backend.account.application.useCases.GetAccountUseCase;
import com.jexis.jexis_backend.audit.domain.AuditAction;
import com.jexis.jexis_backend.audit.domain.AuditLog;
import com.jexis.jexis_backend.audit.infrastructure.AuditLogRepository;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class GetAccountAuditLogsUseCase {
    private final GetAccountUseCase getAccount;
    private final AuditLogRepository logs;

    public record Entry(UUID id, Instant createdAt, UUID actorId, String actorName, AuditLog.ActorType actorType,
            AuditAction action, AuditLog.ResourceType resourceType, UUID resourceId, String resourceName,
            Map<String, AuditLog.Change> changes, Map<String, String> metadata) {
        static Entry from(AuditLog log) {
            return new Entry(log.getId(), log.getCreatedAt(), log.getActorId(), log.getActorName(),
                    log.getActorType(), log.getAction(), log.getResourceType(), log.getResourceId(),
                    log.getResourceName(), log.getChanges(), log.getMetadata());
        }
    }

    public record History(List<Entry> items, int page, int pageSize, long totalItems, int totalPages) {}

    @Transactional(readOnly = true)
    public History execute(UUID accountId, UUID actorId, UUID resourceId, AuditAction action,
            AuditLog.ResourceType resourceType, Instant from, Instant to, String actor, String search,
            int page, int pageSize, Sort.Direction direction) {
        getAccount.execute(accountId);
        var pageable = PageRequest.of(page - 1, pageSize, Sort.by(direction, "createdAt", "id"));
        var result = logs.history(accountId, actorId, resourceId, action, resourceType, from, to,
                pattern(actor), pattern(search), pageable);
        return new History(result.map(Entry::from).getContent(), page, pageSize,
                result.getTotalElements(), result.getTotalPages());
    }

    private String pattern(String value) {
        if (value == null || value.isBlank()) return "%";
        return "%" + value.strip().toLowerCase(Locale.ROOT)
                .replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
    }
}
