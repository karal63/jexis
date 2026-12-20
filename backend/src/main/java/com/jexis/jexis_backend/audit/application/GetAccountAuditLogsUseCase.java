package com.jexis.jexis_backend.audit.application;

import com.jexis.jexis_backend.account.application.useCases.GetAccountUseCase;
import com.jexis.jexis_backend.audit.domain.AuditAction;
import com.jexis.jexis_backend.audit.domain.AuditLog;
import com.jexis.jexis_backend.audit.infrastructure.AuditLogRepository;
import java.time.Instant;
import java.util.List;
import java.util.HashMap;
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
        public static Entry from(AuditLog log, UUID requestId) {
            var details = new HashMap<>(log.getMetadata());
            if (requestId != null) details.put("requestId", requestId.toString());
            return new Entry(log.getId(), log.getCreatedAt(), log.getActorId(), log.getActorName(),
                    log.getActorType(), log.getAction(), log.getResourceType(), log.getResourceId(),
                    log.getResourceName(), log.getChanges(), details);
        }
    }

    public record History(List<Entry> items, int page, int pageSize, long totalItems, int totalPages) {}

    @Transactional(readOnly = true)
    public History execute(UUID accountId, UUID actorId, AuditLog.ActorType actorType, UUID resourceId, AuditAction action,
            AuditLog.ResourceType resourceType, Instant from, Instant to, String actor, String search,
            int page, int pageSize, Sort.Direction direction) {
        getAccount.execute(accountId);
        var pageable = PageRequest.of(page - 1, pageSize, Sort.by(direction, "createdAt", "id"));
        var result = logs.history(accountId, actorId, actorType, resourceId, action, resourceType, from, to,
                pattern(actor), pattern(search), pageable);
        var transfers = result.stream().filter(e -> e.getResourceType() == AuditLog.ResourceType.TRANSFER)
                .map(AuditLog::getResourceId).distinct().toList();
        var links = new HashMap<UUID, UUID>();
        if (!transfers.isEmpty()) {
            logs.requestLinks(accountId, transfers).forEach(l -> links.put(l.getTransactionId(), l.getRequestId()));
        }
        var entries = result.map(e -> Entry.from(e, links.get(e.getResourceId())));
        return new History(entries.getContent(), page, pageSize,
                result.getTotalElements(), result.getTotalPages());
    }

    public static String pattern(String value) {
        if (value == null || value.isBlank()) return "%";
        return "%" + value.strip().toLowerCase(Locale.ROOT)
                .replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
    }
}
