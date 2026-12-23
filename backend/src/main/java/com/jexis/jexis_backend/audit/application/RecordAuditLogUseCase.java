package com.jexis.jexis_backend.audit.application;

import com.jexis.jexis_backend.audit.domain.AuditAction;
import com.jexis.jexis_backend.audit.domain.AuditLog;
import com.jexis.jexis_backend.audit.domain.AuditLog.Change;
import com.jexis.jexis_backend.audit.infrastructure.AuditLogRepository;
import com.jexis.jexis_backend.auth.application.dto.AuthUser;
import com.jexis.jexis_backend.member.domain.entities.Member;
import com.jexis.jexis_backend.member.domain.enums.Role;
import com.jexis.jexis_backend.member.infrastructure.MemberRepository;
import com.jexis.jexis_backend.invitation.domain.MemberInvitation;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import com.jexis.jexis_backend.audit.domain.AuditLog.ResourceType;
import com.jexis.jexis_backend.wallet.domain.entities.Wallet;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(propagation = Propagation.MANDATORY)
public class RecordAuditLogUseCase {
    private final AuditLogRepository logs;
    private final MemberRepository members;
    private final ApplicationEventPublisher events;

    private void save(AuditLog event) {
        events.publishEvent(logs.save(event));
    }

    public void accountCreated(UUID id) {
        user(id, AuditAction.ACCOUNT_CREATED, ResourceType.ACCOUNT, id, id.toString(),
                Map.of("status", new Change(null, "OPEN")), Map.of());
    }

    public void accountDeleted(UUID id) {
        user(id, AuditAction.ACCOUNT_DELETED, ResourceType.ACCOUNT, id, id.toString(),
                Map.of("status", new Change("OPEN", "REMOVED")), Map.of());
    }

    public void accountUpdated(UUID id, Map<String, Change> changes) {
        if (!changes.isEmpty()) stripe(id, AuditAction.ACCOUNT_UPDATED, ResourceType.ACCOUNT, id,
                id.toString(), changes, Map.of());
    }

    public void invitation(MemberInvitation invite, AuditAction action) {
        UUID accountId = invite.getAccount().getId();
        UUID id = invite.getId();
        String label = "#" + id.toString().substring(0, 8);
        var metadata = Map.of("role", invite.getRole().name());
        if (action == AuditAction.MEMBER_INVITATION_EXPIRED) {
            save(new AuditLog(accountId, null, "Jexis", AuditLog.ActorType.SYSTEM, action,
                    ResourceType.INVITATION, id, label, Map.of(), metadata));
        } else {
            user(accountId, action, ResourceType.INVITATION, id, label, Map.of(), metadata);
        }
    }

    public void memberAdded(Member member) {
        record(member, AuditAction.MEMBER_ADDED, "role", null, member.getRole().name());
    }

    public void memberRemoved(Member member) {
        record(member, AuditAction.MEMBER_REMOVED, "role", member.getRole().name(), null);
    }

    public void roleChanged(Member member, Role next) {
        record(member, AuditAction.MEMBER_ROLE_CHANGED, "role", member.getRole().name(), next.name());
    }

    public void displayNameChanged(Member member, String next) {
        record(member, AuditAction.MEMBER_DISPLAY_NAME_CHANGED, "displayName", member.getDisplayName(), next);
    }

    // Snapshot before mutation, including when a member edits their own name or leaves.
    private void record(Member member, AuditAction action, String field, String before, String after) {
        if (Objects.equals(before, after)) return;
        user(member.getAccount().getId(), action, ResourceType.MEMBER, member.getId(),
                member.getEffectiveDisplayName(), Map.of(field, new Change(before, after)), Map.of());
    }

    public void walletCreated(Wallet wallet) {
        wallet(wallet, AuditAction.WALLET_CREATED, "status", null, "OPEN");
    }

    public void walletRenamed(Wallet wallet, String next) {
        wallet(wallet, AuditAction.WALLET_RENAMED, "name", wallet.getName(), next);
    }

    public void walletClosed(Wallet wallet) {
        wallet(wallet, AuditAction.WALLET_CLOSED, "status", "OPEN", "CLOSED");
    }

    private void wallet(Wallet wallet, AuditAction action, String field, String before, String after) {
        user(wallet.getAccount().getId(), action, ResourceType.WALLET, wallet.getId(), wallet.getName(),
                Map.of(field, new Change(before, after)), Map.of("currency", wallet.getCurrency()));
    }

    void stripe(UUID accountId, AuditAction action, ResourceType type, UUID id, String name,
            Map<String, Change> changes, Map<String, String> metadata) {
        save(new AuditLog(accountId, null, "Stripe", AuditLog.ActorType.STRIPE, action,
                type, id, name, changes, metadata));
    }

    void user(UUID accountId, AuditAction action, ResourceType type, UUID id, String name,
            Map<String, Change> changes, Map<String, String> metadata) {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || !(auth.getPrincipal() instanceof AuthUser actor)) {
            throw new IllegalStateException("User audit events require an authenticated user");
        }
        String actorName = members.findByAccountIdAndUserId(accountId, actor.id())
                .map(Member::getEffectiveDisplayName).orElse(actor.name());
        save(new AuditLog(accountId, actor.id(), actorName, AuditLog.ActorType.USER, action,
                type, id, name, changes, metadata));
    }
}
