package com.jexis.jexis_backend.notification.application;

import com.jexis.jexis_backend.audit.domain.AuditAction;
import com.jexis.jexis_backend.audit.domain.AuditLog;
import com.jexis.jexis_backend.member.domain.enums.Role;
import com.jexis.jexis_backend.member.infrastructure.MemberRepository;
import com.jexis.jexis_backend.notification.domain.Notification;
import com.jexis.jexis_backend.notification.domain.Notification.Audience;
import com.jexis.jexis_backend.notification.infrastructure.NotificationRepository;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class DeliverNotifications {
    private final NotificationRepository inbox;
    private final MemberRepository members;

    // Synchronous delivery shares the audit transaction, including its rollback.
    @EventListener
    @Transactional(propagation = Propagation.MANDATORY)
    public void deliver(AuditLog event) {
        // Acceptance also emits MEMBER_ADDED, which already reaches management.
        if (event.getAction() == AuditAction.ACCOUNT_DELETED
                || event.getAction() == AuditAction.MEMBER_INVITATION_ACCEPTED) return;
        UUID accountId = event.getAccountId();
        UUID resource = event.getResourceId();
        UUID personal = switch (event.getResourceType()) {
            case MEMBER -> resource;
            case CARD -> members.cardMember(accountId, resource).orElse(null);
            case CARDHOLDER -> members.holderMember(accountId, resource).orElse(null);
            default -> null;
        };
        boolean billing = event.getResourceType() == AuditLog.ResourceType.SUBSCRIPTION;
        for (var member : members.notificationRecipients(accountId, personal)) {
            if (member.getUserId().equals(event.getActorId())) continue;
            if (billing && member.getRole() != Role.OWNER) continue;
            if (event.getAction() == AuditAction.MEMBER_REMOVED && resource.equals(member.getId())) continue;
            var audience = billing ? Audience.OWNER
                    : member.getId().equals(personal) ? Audience.PERSONAL : Audience.MANAGEMENT;
            inbox.save(new Notification(members.getReferenceById(member.getId()), event, audience));
        }
    }
}
