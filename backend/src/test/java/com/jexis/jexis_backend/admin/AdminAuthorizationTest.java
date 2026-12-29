package com.jexis.jexis_backend.admin;

import static com.jexis.jexis_backend.admin.AdminPermission.*;
import static com.jexis.jexis_backend.user.domain.enums.UserRole.*;
import static org.assertj.core.api.Assertions.assertThat;

import com.jexis.jexis_backend.user.domain.enums.UserRole;
import java.util.List;
import org.junit.jupiter.api.Test;

class AdminAuthorizationTest {
    @Test void delegatedRolesHaveExplicitGrants() {
        check(USER);
        check(MODERATOR);
        check(SUPPORT, CONSOLE_ACCESS, TICKETS_QUEUE, TICKETS_CLAIM, TICKETS_READ, TICKETS_REPLY, TICKETS_STATUS);
        check(ACCESS_MANAGER, CONSOLE_ACCESS, STAFF_READ, STAFF_MANAGE, STAFF_HISTORY_READ);
        check(AUDITOR, CONSOLE_ACCESS, STAFF_HISTORY_READ);
        check(OPERATIONS, CONSOLE_ACCESS, OPERATIONS_READ);
        check(FINANCE, CONSOLE_ACCESS, SUBSCRIPTIONS_READ, INVOICES_READ);
        check(RISK, CONSOLE_ACCESS, CARDS_READ, TRANSACTIONS_READ, AUTHORIZATIONS_READ, DISPUTES_READ);
        assertThat(AdminAuthorization.grants(List.of(ADMIN))).contains(USERS_READ, USERS_CREATE)
                .doesNotContain(STAFF_READ, STAFF_MANAGE, STAFF_HISTORY_READ);
        assertThat(AdminAuthorization.grants(List.of(USER, FINANCE, OPERATIONS)))
                .containsExactlyInAnyOrder(CONSOLE_ACCESS, SUBSCRIPTIONS_READ, INVOICES_READ, OPERATIONS_READ);
    }

    private void check(UserRole role, AdminPermission... permissions) {
        assertThat(AdminAuthorization.grants(List.of(role))).containsExactlyInAnyOrder(permissions);
    }
}
