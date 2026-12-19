package com.jexis.jexis_backend.notification.application;

import com.jexis.jexis_backend.audit.application.GetAccountAuditLogsUseCase;
import com.jexis.jexis_backend.audit.application.GetAccountAuditLogsUseCase.Entry;
import com.jexis.jexis_backend.audit.domain.AuditAction;
import com.jexis.jexis_backend.audit.domain.AuditLog;
import com.jexis.jexis_backend.member.domain.enums.Role;
import com.jexis.jexis_backend.member.infrastructure.MemberRepository;
import com.jexis.jexis_backend.notification.domain.Notification;
import com.jexis.jexis_backend.notification.domain.Notification.Audience;
import com.jexis.jexis_backend.notification.infrastructure.NotificationRepository;
import java.time.Instant;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class NotificationInbox {
    private final NotificationRepository inbox;
    private final MemberRepository members;

    public record Item(UUID id, Instant readAt, Entry event) {}
    public record History(List<Item> items, int page, int pageSize, long totalItems, int totalPages) {}

    private MemberRepository.Recipient recipient(UUID accountId, UUID userId) {
        return members.inboxRecipient(accountId, userId).orElseThrow(() -> new AccessDeniedException("Not a member"));
    }

    public History list(UUID accountId, UUID userId, Boolean unread, AuditAction action, AuditLog.ResourceType resource,
                        Instant from, Instant to, String search, Pageable page) {
        var member = recipient(accountId, userId);
        var result = inbox.history(accountId, member.getId(), Audience.visibleTo(member.getRole()),
                unread, action, resource, from, to, GetAccountAuditLogsUseCase.pattern(search), page);
        var items = result.map(n -> item(n, member.getRole())).getContent();
        return new History(items, page.getPageNumber() + 1, page.getPageSize(),
                result.getTotalElements(), result.getTotalPages());
    }

    private Item item(Notification notification, Role role) {
        var event = notification.getEvent();
        var entry = role == Role.MEMBER ? personalDetails(event) : Entry.from(event, null);
        return new Item(notification.getId(), notification.getReadAt(), entry);
    }

    // Never pass audit identifiers, wallet names or arbitrary future audit fields through to members.
    private Entry personalDetails(AuditLog event) {
        var changes = new LinkedHashMap<String, AuditLog.Change>();
        event.getChanges().forEach((key, change) -> {
            if (Set.of("role", "displayName", "status", "card", "setupLink", "billingAddress").contains(key)
                    || key.startsWith("limit.")) changes.put(key, change);
        });
        String currency = event.getMetadata().get("currency");
        return new Entry(null, event.getCreatedAt(), null, event.getActorName(), event.getActorType(),
                event.getAction(), event.getResourceType(), null, event.getResourceName(), changes,
                currency == null ? Map.of() : Map.of("currency", currency));
    }

    public long unread(UUID accountId, UUID userId) {
        var member = recipient(accountId, userId);
        return inbox.unread(accountId, member.getId(), Audience.visibleTo(member.getRole()));
    }

    @Transactional
    public boolean markRead(UUID accountId, UUID userId, UUID id) {
        var member = recipient(accountId, userId);
        return inbox.markRead(accountId, member.getId(), Audience.visibleTo(member.getRole()), id, Instant.now()) > 0;
    }

    @Transactional
    public void markAllRead(UUID accountId, UUID userId) {
        var member = recipient(accountId, userId);
        inbox.markAllRead(accountId, member.getId(), Audience.visibleTo(member.getRole()), Instant.now());
    }
}
