package com.jexis.jexis_backend.invitation.domain;

import com.jexis.jexis_backend.account.domain.entities.Account;
import com.jexis.jexis_backend.member.domain.entities.Member;
import com.jexis.jexis_backend.member.domain.enums.Role;
import jakarta.persistence.*;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import static com.jexis.jexis_backend.invitation.domain.InvitationStatus.*;

@Entity
@Table(name = "member_invitations")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class MemberInvitation {
    @Id @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Account account;
    private UUID invitedBy;
    private String inviterName;
    private String email;
    @Enumerated(EnumType.STRING)
    private Role role;
    @Enumerated(EnumType.STRING)
    private InvitationStatus status;
    private UUID acceptedBy;
    private Instant createdAt;
    private Instant expiresAt;
    private Instant respondedAt;
    private Instant revokedAt;
    private UUID revokedBy;
    private Instant lastSentAt;
    private int sendCount;
    private Instant capacityNotifiedAt;

    public MemberInvitation(Account account, Member sender, String email, Role role, Instant now) {
        this.account = account;
        this.invitedBy = sender.getUser().getId();
        this.inviterName = sender.getEffectiveDisplayName();
        this.email = email;
        this.role = role;
        this.status = PENDING;
        this.createdAt = now;
        sent(now);
    }

    public String companyName() {
        String name = Stream.of(account.getFirstName(), account.getLastName())
                .filter(s -> s != null && !s.isBlank()).collect(Collectors.joining(" "));
        if (!name.isBlank()) return name;
        return account.getEmail() == null ? "Jexis" : account.getEmail();
    }

    public InvitationStatus statusAt(Instant now) {
        return status == PENDING && !now.isBefore(expiresAt) ? EXPIRED : status;
    }

    public void requirePending(Instant now) {
        if (statusAt(now) != PENDING)
            throw new InvitationException(409, "INVITATION_CLOSED", "Invitation is no longer pending");
    }

    public boolean expire(Instant now) {
        if (status != PENDING || statusAt(now) != EXPIRED) return false;
        status = EXPIRED;
        return true;
    }

    public void resend(Instant now) {
        requirePending(now);
        if (now.isBefore(lastSentAt.plusSeconds(60)))
            throw new InvitationException(429, "INVITATION_COOLDOWN", "Wait a minute before resending");
        sent(now);
    }

    private void sent(Instant now) {
        lastSentAt = now;
        expiresAt = now.plus(Duration.ofDays(7));
        sendCount++;
    }

    public void revoke(UUID actor, Instant now) {
        requirePending(now);
        revokedBy = actor;
        revokedAt = now;
        status = REVOKED;
    }

    public void respond(UUID actor, boolean accept, Instant now) {
        requirePending(now);
        respondedAt = now;
        status = accept ? ACCEPTED : DECLINED;
        if (accept) acceptedBy = actor;
    }

    public boolean notifyCapacity(Instant now) {
        if (capacityNotifiedAt != null) return false;
        capacityNotifiedAt = now;
        return true;
    }
}
