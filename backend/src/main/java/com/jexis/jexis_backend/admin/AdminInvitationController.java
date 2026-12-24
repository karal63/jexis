package com.jexis.jexis_backend.admin;

import com.jexis.jexis_backend.common.dtoHelpers.DtoHelper;
import com.jexis.jexis_backend.invitation.domain.InvitationStatus;
import com.jexis.jexis_backend.invitation.infrastructure.InvitationRepository;
import com.jexis.jexis_backend.member.domain.enums.Role;
import java.time.Instant;
import java.util.Locale;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequiredArgsConstructor
public class AdminInvitationController {
    private final InvitationRepository invitations;

    public record Invitation(UUID id, String email, Role role, InvitationStatus status,
            Instant createdAt, Instant expiresAt, Instant capacityNotifiedAt, UUID invitedBy, UUID acceptedBy) {}

    @GetMapping("/admin/accounts/{accountId}/invitations")
    @PreAuthorize("@adminAuthorization.has('MEMBERS_READ')")
    public AdminPage<Invitation> invitations(@PathVariable UUID accountId,
            @RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "20") int pageSize,
            @RequestHeader(value = "X-Jexis-Search", required = false) String encodedSearch) {
        var term = AdminQuery.search(encodedSearch, "");
        var now = Instant.now();
        var rows = invitations.findByAccountIdAndEmailContainingOrderByCreatedAtDescIdDesc(accountId,
                term == null ? "" : term.toLowerCase(Locale.ROOT), AdminQuery.page(page, pageSize, Sort.unsorted()));
        return AdminPage.of(rows.map(i -> new Invitation(i.getId(), DtoHelper.maskedEmail(i.getEmail()),
                i.getRole(), i.statusAt(now), i.getCreatedAt(), i.getExpiresAt(), i.getCapacityNotifiedAt(),
                i.getInvitedBy(), i.getAcceptedBy())));
    }
}
