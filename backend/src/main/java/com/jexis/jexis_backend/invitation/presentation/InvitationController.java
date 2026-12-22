package com.jexis.jexis_backend.invitation.presentation;

import com.jexis.jexis_backend.auth.application.dto.AuthUser;
import com.jexis.jexis_backend.invitation.application.CreateInvitation;
import com.jexis.jexis_backend.invitation.application.InvitationDto;
import com.jexis.jexis_backend.invitation.application.InvitationService;
import com.jexis.jexis_backend.invitation.domain.InvitationException;
import com.jexis.jexis_backend.invitation.domain.InvitationStatus;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequiredArgsConstructor
public class InvitationController {
    private static final String MANAGE = "@memberAuthorization.canManage(authentication.principal.id(), #accountId)";
    private static final String COMPANY = "/accounts/{accountId}/invitations";
    private final InvitationService service;

    @PreAuthorize(MANAGE)
    @PostMapping(COMPANY)
    public InvitationDto invite(@PathVariable UUID accountId, @AuthenticationPrincipal AuthUser actor,
            @Valid @RequestBody CreateInvitation request) {
        return service.create(accountId, actor.id(), request);
    }

    @PreAuthorize(MANAGE)
    @GetMapping(COMPANY)
    public InvitationService.History history(@PathVariable UUID accountId, @AuthenticationPrincipal AuthUser actor,
            @RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "20") int pageSize,
            @RequestParam(defaultValue = "") String search) {
        return service.history(accountId, actor.id(), page, pageSize, search);
    }

    @PreAuthorize(MANAGE)
    @PostMapping(COMPANY + "/{id}/resend")
    public InvitationDto resend(@PathVariable UUID accountId, @PathVariable UUID id, @AuthenticationPrincipal AuthUser actor) {
        return service.resend(accountId, id, actor.id());
    }

    @PreAuthorize(MANAGE)
    @PostMapping(COMPANY + "/{id}/revoke")
    public InvitationDto revoke(@PathVariable UUID accountId, @PathVariable UUID id, @AuthenticationPrincipal AuthUser actor) {
        return service.revoke(accountId, id, actor.id());
    }

    @GetMapping("/me/invitations")
    public List<InvitationDto> incoming(@AuthenticationPrincipal AuthUser actor) {
        return service.incoming(actor.id());
    }

    @GetMapping("/me/invitations/{id}")
    public InvitationDto review(@PathVariable UUID id, @AuthenticationPrincipal AuthUser actor) {
        return service.review(id, actor.id());
    }

    @PostMapping("/me/invitations/{id}/accept")
    public InvitationDto accept(@PathVariable UUID id, @AuthenticationPrincipal AuthUser actor) {
        var result = service.respond(id, actor.id(), true);
        if (result.status() == InvitationStatus.PENDING)
            throw new InvitationException(409, "INVITATION_CAPACITY", "The company cannot add more members right now");
        return result;
    }

    @PostMapping("/me/invitations/{id}/decline")
    public InvitationDto decline(@PathVariable UUID id, @AuthenticationPrincipal AuthUser actor) {
        return service.respond(id, actor.id(), false);
    }
}
