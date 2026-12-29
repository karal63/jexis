package com.jexis.jexis_backend.admin;

import com.jexis.jexis_backend.auth.application.security.AuthSessionService;
import com.jexis.jexis_backend.auth.application.security.StepUpService.Purpose;
import com.jexis.jexis_backend.auth.infrastructure.security.RequireStepUp;
import com.jexis.jexis_backend.card.application.useCases.EditCardUseCase;
import com.jexis.jexis_backend.common.web.error.DomainException;
import com.jexis.jexis_backend.user.domain.entities.User;
import com.jexis.jexis_backend.user.domain.enums.UserRole;
import com.jexis.jexis_backend.user.domain.exceptions.UserNotFoundException;
import com.jexis.jexis_backend.user.infrastructure.UserRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/admin")
@RequiredArgsConstructor
public class AdminActionController {
    private final UserRepository users;
    private final AuthSessionService sessions;
    private final AdminActionHistory history;
    private final EditCardUseCase cards;

    // Keep credentials, payment details and free-form customer data out of the audit trail.
    public enum Reason { SECURITY_INCIDENT, CUSTOMER_REQUEST, RISK_REVIEW, REVIEW_COMPLETED, CATALOG_UPDATE, BILLING_CORRECTION }
    public record Confirmation(@NotNull Reason reason) {}

    @GetMapping("/actions/{targetId}")
    @PreAuthorize("@adminAuthorization.has('ACTIONS_READ')")
    public AdminPage<AdminActionHistory.Entry> history(@PathVariable UUID targetId,
            @RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "20") int pageSize,
            @RequestParam(defaultValue = "desc") String sortDirection) {
        var paging = AdminQuery.page(page, pageSize, Sort.by(AdminQuery.direction(sortDirection), "createdAt", "id"));
        return AdminPage.of(history.findByTargetIdAndOperatorReasonIsNotNullAndOutcomeNotAndActionNot(
                targetId, "CHALLENGED", AdminPermission.STAFF_MANAGE.key(), paging));
    }

    @PostMapping("/users/{userId}/revoke-sessions")
    @PreAuthorize("@adminAuthorization.has('SESSIONS_REVOKE')")
    @RequireStepUp(Purpose.ADMIN_ACTION)
    @Transactional
    public void revokeSessions(@PathVariable UUID userId, @Valid @RequestBody Confirmation confirmation) {
        customer(userId);
        sessions.revokeAll(userId);
    }

    @PostMapping("/users/{userId}/suspend")
    @PreAuthorize("@adminAuthorization.has('USERS_SUSPEND')")
    @RequireStepUp(Purpose.ADMIN_ACTION)
    @Transactional
    public void suspend(@PathVariable UUID userId, @Valid @RequestBody Confirmation confirmation) {
        var target = customer(userId);
        if (target.isSuspended()) throw new AccessChanged();
        sessions.revokeAll(userId);
        target.setSuspended(true);
    }

    @PostMapping("/users/{userId}/reactivate")
    @PreAuthorize("@adminAuthorization.has('USERS_REACTIVATE')")
    @RequireStepUp(Purpose.ADMIN_ACTION)
    @Transactional
    public void reactivate(@PathVariable UUID userId, @Valid @RequestBody Confirmation confirmation) {
        var target = customer(userId);
        if (!target.isSuspended()) throw new AccessChanged();
        target.setSuspended(false);
    }

    @PostMapping("/accounts/{accountId}/cards/{cardId}/freeze")
    @PreAuthorize("@adminAuthorization.has('CARDS_FREEZE')")
    @RequireStepUp(Purpose.ADMIN_ACTION)
    public void freeze(@PathVariable UUID accountId, @PathVariable UUID cardId,
            @Valid @RequestBody Confirmation confirmation) {
        cards.freezeForAdmin(cardId, accountId);
    }

    private User customer(UUID id) {
        var user = users.findForSessionUpdate(id).orElseThrow(UserNotFoundException::new);
        if (user.getRoles().stream().anyMatch(role -> role != UserRole.USER))
            throw new AccessDeniedException("Staff access requires separate management");
        return user;
    }

    private static class AccessChanged extends DomainException {
        AccessChanged() {
            super(409, "USER_ACCESS_CHANGED", "Refresh the customer access status");
        }
    }
}
