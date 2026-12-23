package com.jexis.jexis_backend.invitation.application;

import com.jexis.jexis_backend.audit.application.RecordAuditLogUseCase;
import com.jexis.jexis_backend.audit.domain.AuditAction;
import com.jexis.jexis_backend.invitation.domain.MemberInvitation;
import com.jexis.jexis_backend.invitation.infrastructure.InvitationRepository;
import java.time.Instant;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class InvitationExpiry {
    private final InvitationRepository invitations;
    private final RecordAuditLogUseCase audit;

    // Reads and writes also check the deadline, independently of this history cleanup.
    @Scheduled(fixedDelay = 60000)
    @Transactional
    public void expireDue() {
        Instant now = Instant.now();
        for (var id : invitations.due(now, PageRequest.of(0, 100))) {
            invitations.lockById(id).ifPresent(i -> expire(i, now));
        }
    }

    public boolean expire(MemberInvitation invitation, Instant now) {
        if (!invitation.expire(now)) return false;
        audit.invitation(invitation, AuditAction.MEMBER_INVITATION_EXPIRED);
        return true;
    }
}
