package com.jexis.jexis_backend.invitation.application;

import com.jexis.jexis_backend.invitation.domain.InvitationStatus;
import com.jexis.jexis_backend.invitation.domain.MemberInvitation;
import com.jexis.jexis_backend.member.domain.enums.Role;
import java.time.Instant;
import java.util.UUID;

public record InvitationDto(UUID id, UUID accountId, String companyName, String inviterName,
        String email, Role role, InvitationStatus status, Instant createdAt, Instant expiresAt,
        Instant lastSentAt, int sendCount, Instant respondedAt, Instant revokedAt, UUID memberId) {
    public static InvitationDto of(MemberInvitation i, UUID memberId) {
        return new InvitationDto(i.getId(), i.getAccount().getId(), i.companyName(), i.getInviterName(),
                i.getEmail(), i.getRole(), i.statusAt(Instant.now()), i.getCreatedAt(), i.getExpiresAt(),
                i.getLastSentAt(), i.getSendCount(), i.getRespondedAt(), i.getRevokedAt(), memberId);
    }
}
