package com.jexis.jexis_backend.admin;

import static com.jexis.jexis_backend.admin.AdminPermission.*;

import com.jexis.jexis_backend.auth.application.dto.AuthUser;
import com.jexis.jexis_backend.user.domain.enums.UserRole;
import jakarta.servlet.http.HttpServletRequest;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;

@Component
@RequiredArgsConstructor
public class AdminAuthorization {
    private static final Map<UserRole, Set<AdminPermission>> GRANTS = Map.of(
            UserRole.ACCESS_MANAGER, Set.of(CONSOLE_ACCESS, STAFF_READ, STAFF_MANAGE, STAFF_HISTORY_READ),
            // Support gains ticket permissions when the inbox is available.
            UserRole.SUPPORT, Set.of(CONSOLE_ACCESS),
            UserRole.FINANCE, Set.of(CONSOLE_ACCESS, SUBSCRIPTIONS_READ, INVOICES_READ),
            UserRole.RISK, Set.of(CONSOLE_ACCESS, CARDS_READ, TRANSACTIONS_READ, AUTHORIZATIONS_READ, DISPUTES_READ),
            UserRole.OPERATIONS, Set.of(CONSOLE_ACCESS, OPERATIONS_READ),
            UserRole.AUDITOR, Set.of(CONSOLE_ACCESS, STAFF_HISTORY_READ),
            UserRole.ADMIN, Set.of(
                    CONSOLE_ACCESS, OPERATIONS_READ, ANALYTICS_READ, USERS_READ, USERS_CREATE, USERS_EDIT, USERS_DELETE, USERS_PASSWORD,
                    SESSIONS_REVOKE, USERS_SUSPEND, USERS_REACTIVATE, CARDS_FREEZE, ACTIONS_READ,
                    COMPANIES_READ, COMPANY_HISTORY_READ, MEMBERS_READ, CARDS_READ, CARDHOLDERS_READ,
                    WALLETS_READ, EXTERNAL_ACCOUNTS_READ, TRANSACTIONS_READ, AUTHORIZATIONS_READ,
                    TRANSFERS_READ, FINANCIAL_ACTIVITY_READ, RECONCILIATION_READ, ACTION_REQUIRED_READ,
                    DISPUTES_READ, DISPUTES_SUBMIT, INVOICES_READ, SUBSCRIPTIONS_READ, PLANS_READ,
                    INVOICES_RETRY, SUBSCRIPTIONS_WRITE, PLANS_WRITE, ENTITLEMENTS_READ, ENTITLEMENTS_WRITE));

    public record Decision(UUID actor, AdminPermission permission, String denial) {}
    private final HttpServletRequest request;

    // Shared DTOs can be nested several levels deep. Apply the same redaction at every level
    // when the global override, rather than a customer permission, authorized this request.
    public static boolean usingGlobalAccess() {
        var attributes = RequestContextHolder.getRequestAttributes();
        return attributes != null && attributes.getAttribute(Decision.class.getName(), RequestAttributes.SCOPE_REQUEST)
                instanceof Decision decision && decision.denial() == null;
    }

    static Map<UserRole, Set<AdminPermission>> catalog() {
        return GRANTS;
    }

    public static boolean isStaff(UserRole role) {
        return GRANTS.containsKey(role);
    }

    public static void requireNonStaff(Collection<UserRole> roles) {
        if (roles.stream().anyMatch(AdminAuthorization::isStaff))
            throw new AccessDeniedException("Remove staff access first");
    }

    static Set<AdminPermission> grants(Collection<UserRole> roles) {
        var grants = EnumSet.noneOf(AdminPermission.class);
        for (var role : roles) grants.addAll(GRANTS.getOrDefault(role, Set.of()));
        return grants;
    }

    private String denial(AuthUser user, AdminPermission permission) {
        if (!grants(user.roles()).contains(permission) || !Boolean.TRUE.equals(user.isActivated()))
            return "USER_NOT_AUTHORIZED";
        if (!user.enrolled()) return "ADMIN_2FA_SETUP_REQUIRED";
        if (user.sessionId() == null || !user.totpVerified()) return "ADMIN_2FA_LOGIN_REQUIRED";
        return null;
    }

    public Set<AdminPermission> resolve(AuthUser user) {
        return denial(user, CONSOLE_ACCESS) == null ? grants(user.roles()) : Set.of();
    }

    // Shared endpoints check the customer policy first. Only the global fallback reaches here.
    public boolean has(AdminPermission permission) {
        return check(permission, false);
    }

    // Shared customer and legacy response formats are outside the specialist directories.
    public boolean hasPlatform(AdminPermission permission) {
        return check(permission, true);
    }

    public static boolean restrictedDirectory() {
        var attributes = RequestContextHolder.getRequestAttributes();
        return attributes != null && Boolean.TRUE.equals(attributes.getAttribute(
                AdminAuthorization.class.getName(), RequestAttributes.SCOPE_REQUEST));
    }

    private boolean check(AdminPermission permission, boolean platformOnly) {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !(auth.getPrincipal() instanceof AuthUser user)) return false;
        boolean specialist = !user.roles().contains(UserRole.ADMIN);
        String denial = platformOnly && specialist ? "USER_NOT_AUTHORIZED" : denial(user, permission);
        request.setAttribute(AdminAuthorization.class.getName(), specialist);
        request.setAttribute(Decision.class.getName(), new Decision(user.id(), permission, denial));
        return denial == null;
    }

    public boolean canCreate(List<UserRole> roles) {
        if (roles.equals(List.of(UserRole.USER))) return has(USERS_CREATE);
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof AuthUser user)
            request.setAttribute(Decision.class.getName(), new Decision(user.id(), STAFF_MANAGE, "ACCESS_DENIED"));
        return false;
    }
}
