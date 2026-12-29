package com.jexis.jexis_backend.admin;

import com.jexis.jexis_backend.auth.application.dto.AuthUser;
import com.jexis.jexis_backend.support.TicketService;
import com.jexis.jexis_backend.auth.application.security.AuthSessionService;
import com.jexis.jexis_backend.auth.application.security.StepUpService.Purpose;
import com.jexis.jexis_backend.auth.infrastructure.AuthSessionRepository;
import com.jexis.jexis_backend.auth.infrastructure.UserTwoFactorRepository;
import com.jexis.jexis_backend.auth.infrastructure.security.RequireStepUp;
import com.jexis.jexis_backend.common.dtoHelpers.DtoHelper;
import com.jexis.jexis_backend.common.web.error.DomainException;
import com.jexis.jexis_backend.user.domain.entities.User;
import com.jexis.jexis_backend.user.domain.enums.UserRole;
import com.jexis.jexis_backend.user.domain.exceptions.UserNotFoundException;
import com.jexis.jexis_backend.user.infrastructure.UserRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/admin/staff")
@RequiredArgsConstructor
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public class AdminStaffController {
    private final ApplicationEventPublisher events;
    private final UserRepository users;
    private final UserTwoFactorRepository factors;
    private final StaffHistory history;
    private final AuthSessionService sessions;
    private final AuthSessionRepository sessionStore;

    private final TicketService tickets;

    public record Receipt(UUID requestId) {}
    public record Member(UUID id, String publicId, String name, String email, Set<UserRole> roles,
                         boolean active, boolean enrolled) {}
    public record Details(Member member, long revision, Set<AdminPermission> permissions) {}
    public enum Reason { ONBOARDING, RESPONSIBILITY_CHANGE, SECURITY_INCIDENT, OFFBOARDING }
    public record Change(@NotNull @PositiveOrZero Long revision, @NotNull List<@NotNull UserRole> roles,
                         @NotNull Reason reason) {}

    private static Member member(User user, boolean enrolled) {
        var roles = EnumSet.noneOf(UserRole.class);
        user.getRoles().stream().filter(AdminAuthorization::isStaff).forEach(roles::add);
        return new Member(user.getId(), user.getPublicId(), user.getFirstName() + " " + user.getLastName(),
                DtoHelper.maskedEmail(user.getEmail()), roles,
                user.getIsActivated() && !user.isSuspended() && !user.getIsDeleted(), enrolled);
    }

    private Details details(User user) {
        var member = member(user, factors.existsById(user.getId()));
        return new Details(member, history.revision(user.getId()), AdminAuthorization.grants(member.roles()));
    }

    @GetMapping
    @PreAuthorize("@adminAuthorization.has('STAFF_READ')")
    public AdminPage<Member> list(@RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int pageSize, @RequestParam(required = false) UserRole role,
            @RequestHeader(value = "X-Jexis-Search", required = false) String encoded) {
        if (role != null && !AdminAuthorization.isStaff(role)) throw new AdminQuery.InvalidQuery();
        var search = AdminQuery.search(encoded, null);
        var rows = users.findStaff(role == null ? AdminAuthorization.catalog().keySet() : Set.of(role),
                search == null ? "" : AdminQuery.literal(search), AdminQuery.page(page, pageSize, Sort.by("lastName", "id")));
        var enabled = factors.findEnabledUserIds(rows.stream().map(User::getId).toList());
        return AdminPage.of(rows.map(user -> member(user, enabled.contains(user.getId()))));
    }

    @GetMapping("/roles")
    @PreAuthorize("@adminAuthorization.has('STAFF_READ')")
    public Map<UserRole, Set<AdminPermission>> roles() {
        return AdminAuthorization.catalog();
    }

    @GetMapping("/candidate")
    @PreAuthorize("@adminAuthorization.has('STAFF_MANAGE')")
    public Details candidate(@RequestHeader(value = "X-Jexis-Search", required = false) String encoded) {
        var id = AdminQuery.search(encoded, null);
        if (id == null) throw new AdminQuery.InvalidQuery();
        return details(users.findByPublicIdAndIsDeletedFalse(id).orElseThrow(UserNotFoundException::new));
    }

    @GetMapping("/{userId}")
    @PreAuthorize("@adminAuthorization.has('STAFF_READ')")
    public Details get(@PathVariable UUID userId) {
        var data = details(users.findById(userId).orElseThrow(UserNotFoundException::new));
        if (data.member.roles.isEmpty() && data.revision == 0) throw new UserNotFoundException();
        return data;
    }

    @GetMapping("/history")
    @PreAuthorize("@adminAuthorization.has('STAFF_HISTORY_READ')")
    public AdminPage<StaffHistory.Entry> history(@RequestParam(required = false) UUID userId,
            @RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "20") int pageSize) {
        var paging = AdminQuery.page(page, pageSize, Sort.by(Sort.Direction.DESC, "createdAt", "id"));
        return AdminPage.of(userId == null ? history.findAllBy(paging) : history.findByTargetId(userId, paging));
    }

    @PutMapping("/{userId}/roles")
    @PreAuthorize("@adminAuthorization.has('STAFF_MANAGE')")
    @RequireStepUp(Purpose.ADMIN_ACTION)
    @Transactional
    public Receipt change(@AuthenticationPrincipal AuthUser actor, @PathVariable UUID userId,
                          @Valid @RequestBody Change change) {
        if (actor.id().equals(userId)) throw new AccessDeniedException("Cannot change own roles");
        var desired = EnumSet.noneOf(UserRole.class);
        for (var role : change.roles)
            if (!AdminAuthorization.isStaff(role) || !desired.add(role)) throw new AdminQuery.InvalidQuery();

        // Lock in stable order. A different, verified manager must still be active at commit.
        for (UUID id : List.of(actor.id(), userId).stream().sorted().toList())
            users.findForAccessUpdate(id).orElseThrow(UserNotFoundException::new);
        var principal = sessionStore.findPrincipal(actor.sessionId(), actor.id(), Instant.now());
        if (principal.stream().noneMatch(row -> row.getRole() == UserRole.ACCESS_MANAGER
                && row.getActivated() && row.getTotpVerified() && row.getEnrolled()))
            throw new AccessDeniedException("Access changed");

        var target = users.findById(userId).orElseThrow(UserNotFoundException::new);
        var before = member(target, false);
        if (history.revision(userId) != change.revision || before.roles.equals(desired)
                || (!before.active && !before.roles.containsAll(desired))) throw new StaffConflict();

        if (before.roles.contains(UserRole.SUPPORT) && !desired.contains(UserRole.SUPPORT))
            tickets.releaseAll(userId);
        sessions.revokeAll(userId);
        target.getRoles().removeIf(AdminAuthorization::isStaff);
        target.getRoles().addAll(desired);
        if (target.getRoles().isEmpty()) target.getRoles().add(UserRole.USER);
        UUID requestId = UUID.randomUUID();
        history.save(new StaffChange(requestId, actor.id(), userId, change.revision + 1,
                before.roles, desired, change.reason.name()));
        events.publishEvent(new StaffAccessEvents.Changed(userId));
        return new Receipt(requestId);
    }

    private static class StaffConflict extends DomainException {
        StaffConflict() { super(409, "STAFF_CHANGED", "Refresh staff access before saving"); }
    }
}
