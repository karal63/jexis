package com.jexis.jexis_backend.notification.infrastructure;

import com.jexis.jexis_backend.audit.domain.AuditAction;
import com.jexis.jexis_backend.audit.domain.AuditLog.ResourceType;
import com.jexis.jexis_backend.notification.domain.Notification;
import com.jexis.jexis_backend.notification.domain.Notification.Audience;
import java.time.Instant;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

public interface NotificationRepository extends Repository<Notification, UUID> {
    Notification save(Notification notification);

    String VISIBLE = " n.accountId = :accountId and n.recipient.id = :recipient and n.audience in :audiences ";

    @EntityGraph(attributePaths = "event")
    @Query("select n from Notification n join n.event e where " + VISIBLE + """
            and e.accountId = :accountId
            and (:unread is null or (:unread = true and n.readAt is null) or (:unread = false and n.readAt is not null))
            and (:action is null or e.action = :action)
            and (:resourceType is null or e.resourceType = :resourceType)
            and (cast(:since as Instant) is null or n.createdAt >= :since)
            and (cast(:until as Instant) is null or n.createdAt < :until)
            and (lower(e.resourceName) like :pattern escape '!' or lower(e.actorName) like :pattern escape '!')
            """)
    Page<Notification> history(UUID accountId, UUID recipient, Set<Audience> audiences,
            Boolean unread, AuditAction action, ResourceType resourceType, Instant since, Instant until,
            String pattern, Pageable pageable);

    @Query("select count(n) from Notification n where " + VISIBLE + " and n.readAt is null")
    long unread(UUID accountId, UUID recipient, Set<Audience> audiences);

    @Modifying
    @Query("update Notification n set n.readAt = coalesce(n.readAt, :now) where " + VISIBLE + " and n.id = :id")
    int markRead(UUID accountId, UUID recipient, Set<Audience> audiences, UUID id, Instant now);

    @Modifying
    @Query("update Notification n set n.readAt = :now where " + VISIBLE + " and n.readAt is null")
    int markAllRead(UUID accountId, UUID recipient, Set<Audience> audiences, Instant now);
}
