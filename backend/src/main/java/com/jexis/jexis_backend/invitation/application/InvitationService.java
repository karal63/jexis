package com.jexis.jexis_backend.invitation.application;

import com.jexis.jexis_backend.account.application.useCases.LockAccountUseCase;
import com.jexis.jexis_backend.audit.application.RecordAuditLogUseCase;
import com.jexis.jexis_backend.common.ratelimit.RateLimitService;
import com.jexis.jexis_backend.invitation.domain.InvitationException;
import com.jexis.jexis_backend.invitation.domain.MemberInvitation;
import com.jexis.jexis_backend.invitation.infrastructure.InvitationRepository;
import com.jexis.jexis_backend.member.application.dto.CreateMemberDto;
import com.jexis.jexis_backend.member.application.useCases.AddMemberUseCase;
import com.jexis.jexis_backend.member.domain.entities.Member;
import com.jexis.jexis_backend.member.domain.enums.Role;
import com.jexis.jexis_backend.member.domain.exceptions.MemberExistsException;
import com.jexis.jexis_backend.member.infrastructure.MemberRepository;
import com.jexis.jexis_backend.user.application.useCases.GetUserUseCase;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static com.jexis.jexis_backend.audit.domain.AuditAction.*;

@Service
@RequiredArgsConstructor
@Transactional
public class InvitationService {
    private final InvitationRepository invitations;
    private final MemberRepository members;
    private final LockAccountUseCase lockAccount;
    private final GetUserUseCase users;
    private final AddMemberUseCase addMember;
    private final InvitationMail mail;
    private final InvitationExpiry expiry;
    private final RecordAuditLogUseCase audit;

    private Member manager(UUID accountId, UUID actor, Role target) {
        return members.findByAccountIdAndUserId(accountId, actor)
                .filter(m -> !m.getAccount().getIsDeleted() && !m.getUser().getIsDeleted())
                .filter(m -> m.getRole() == Role.OWNER || (m.getRole() == Role.ADMIN && target == Role.MEMBER))
                .orElseThrow(() -> new AccessDeniedException("Cannot manage this invitation"));
    }

    private String verifiedEmail(UUID actor) {
        var user = users.execute(actor);
        if (!Boolean.TRUE.equals(user.getIsActivated()))
            throw new InvitationException(403, "INVITATION_VERIFY_EMAIL", "Verify your email first");
        return RateLimitService.normalizeEmail(user.getEmail());
    }

    public InvitationDto create(UUID accountId, UUID actor, CreateInvitation request) {
        var account = lockAccount.execute(accountId);
        var sender = manager(accountId, actor, request.role());
        if (members.existsByAccountIdAndUserEmailIgnoreCase(accountId, request.email()))
            throw new MemberExistsException();
        Instant now = Instant.now();
        invitations.pending(accountId, request.email()).ifPresent(existing -> {
            if (!expiry.expire(existing, now))
                throw new InvitationException(409, "INVITATION_PENDING", "This email already has a pending invitation");
            // Free the partial unique index before Hibernate executes the new insert.
            invitations.flush();
        });
        var invitation = invitations.save(new MemberInvitation(account, sender, request.email(), request.role(), now));
        mail.enqueue(invitation);
        audit.invitation(invitation, MEMBER_INVITATION_CREATED);
        return InvitationDto.of(invitation, null);
    }

    public record History(List<InvitationDto> items, int page, int pageSize, long totalItems, int totalPages) {}

    @Transactional(readOnly = true)
    public History history(UUID accountId, UUID actor, int page, int pageSize, String search) {
        manager(accountId, actor, Role.MEMBER);
        if (page < 1 || pageSize < 1 || pageSize > 100)
            throw new InvitationException(400, "INVALID_QUERY", "Invalid pagination");
        var result = invitations.findByAccountIdAndEmailContainingOrderByCreatedAtDescIdDesc(
                accountId, RateLimitService.normalizeEmail(search), PageRequest.of(page - 1, pageSize));
        var accepted = result.stream().map(MemberInvitation::getAcceptedBy).filter(Objects::nonNull).toList();
        Map<UUID, UUID> memberIds = accepted.isEmpty() ? Map.of() : members.membersForUsers(accountId, accepted)
                .stream().collect(Collectors.toMap(MemberRepository.Recipient::getUserId, MemberRepository.Recipient::getId));
        var items = result.stream().map(i -> InvitationDto.of(i,
                i.getAcceptedBy() == null ? null : memberIds.get(i.getAcceptedBy()))).toList();
        return new History(items, page, pageSize, result.getTotalElements(), result.getTotalPages());
    }

    private MemberInvitation locked(UUID accountId, UUID id) {
        lockAccount.execute(accountId);
        return invitations.findByAccountIdAndId(accountId, id).orElseThrow(InvitationException::missing);
    }

    public InvitationDto resend(UUID accountId, UUID id, UUID actor) {
        var invitation = locked(accountId, id);
        manager(accountId, actor, invitation.getRole());
        invitation.resend(Instant.now());
        mail.enqueue(invitation);
        audit.invitation(invitation, MEMBER_INVITATION_RESENT);
        return InvitationDto.of(invitation, null);
    }

    public InvitationDto revoke(UUID accountId, UUID id, UUID actor) {
        var invitation = locked(accountId, id);
        manager(accountId, actor, invitation.getRole());
        invitation.revoke(actor, Instant.now());
        audit.invitation(invitation, MEMBER_INVITATION_REVOKED);
        return InvitationDto.of(invitation, null);
    }

    @Transactional(readOnly = true)
    public List<InvitationDto> incoming(UUID actor) {
        return invitations.incoming(verifiedEmail(actor), Instant.now()).stream()
                .map(i -> InvitationDto.of(i, null)).toList();
    }

    @Transactional(readOnly = true)
    public InvitationDto review(UUID id, UUID actor) {
        var invitation = invitations.findByIdAndEmailAndAccountIsDeletedFalse(id, verifiedEmail(actor))
                .orElseThrow(InvitationException::missing);
        return InvitationDto.of(invitation, null);
    }

    public InvitationDto respond(UUID id, UUID actor, boolean accept) {
        String email = verifiedEmail(actor);
        // Resolve only the account ID before locking. Never reuse a stale invitation after waiting.
        UUID accountId = invitations.recipientAccount(id, email).orElseThrow(InvitationException::missing);
        var invitation = locked(accountId, id);
        Instant now = Instant.now();
        invitation.requirePending(now);
        UUID memberId = null;
        if (accept) {
            var result = addMember.tryAdd(new CreateMemberDto(accountId, actor, invitation.getRole()));
            if (result.denial() != null) {
                if (invitation.notifyCapacity(now)) audit.invitation(invitation, MEMBER_INVITATION_BLOCKED);
                return InvitationDto.of(invitation, null);
            }
            memberId = result.member().getId();
        }
        invitation.respond(actor, accept, now);
        audit.invitation(invitation, accept ? MEMBER_INVITATION_ACCEPTED : MEMBER_INVITATION_DECLINED);
        return InvitationDto.of(invitation, memberId);
    }
}
