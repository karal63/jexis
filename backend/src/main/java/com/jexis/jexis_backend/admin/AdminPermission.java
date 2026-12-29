package com.jexis.jexis_backend.admin;

import com.fasterxml.jackson.annotation.JsonValue;

public enum AdminPermission {
    CONSOLE_ACCESS("admin.console.access"),
    OPERATIONS_READ("admin.operations.read"),
    ANALYTICS_READ("admin.analytics.read"),
    USERS_READ("admin.users.read"),
    SESSIONS_REVOKE("admin.sessions.revoke"),
    USERS_SUSPEND("admin.users.suspend"),
    USERS_REACTIVATE("admin.users.reactivate"),
    ACTIONS_READ("admin.actions.read"),
    USERS_CREATE("admin.users.create"),
    USERS_EDIT("admin.users.edit"),
    USERS_DELETE("admin.users.delete"),
    USERS_PASSWORD("admin.users.password"),
    TICKETS_QUEUE("admin.tickets.queue"),
    TICKETS_CLAIM("admin.tickets.claim"),
    TICKETS_READ("admin.tickets.read"),
    TICKETS_REPLY("admin.tickets.reply"),
    TICKETS_STATUS("admin.tickets.status"),
    STAFF_READ("admin.staff.read"),
    STAFF_HISTORY_READ("admin.staff.history.read"),
    STAFF_MANAGE("admin.staff.manage"),
    COMPANIES_READ("admin.companies.read"),
    COMPANY_HISTORY_READ("admin.companies.history.read"),
    MEMBERS_READ("admin.members.read"),
    CARDS_FREEZE("admin.cards.freeze"),
    CARDS_READ("admin.cards.read"),
    CARDHOLDERS_READ("admin.cardholders.read"),
    WALLETS_READ("admin.wallets.read"),
    EXTERNAL_ACCOUNTS_READ("admin.external-accounts.read"),
    TRANSACTIONS_READ("admin.transactions.read"),
    AUTHORIZATIONS_READ("admin.authorizations.read"),
    TRANSFERS_READ("admin.transfers.read"),
    FINANCIAL_ACTIVITY_READ("admin.financial-activity.read"),
    RECONCILIATION_READ("admin.reconciliation.read"),
    ACTION_REQUIRED_READ("admin.action-required.read"),
    DISPUTES_READ("admin.disputes.read"),
    DISPUTES_SUBMIT("admin.disputes.submit"),
    INVOICES_RETRY("admin.invoices.retry"),
    SUBSCRIPTIONS_WRITE("admin.subscriptions.write"),
    INVOICES_READ("admin.invoices.read"),
    SUBSCRIPTIONS_READ("admin.subscriptions.read"),
    PLANS_READ("admin.plans.read"),
    PLANS_WRITE("admin.plans.write"),
    ENTITLEMENTS_READ("admin.entitlements.read"),
    ENTITLEMENTS_WRITE("admin.entitlements.write");

    private final String key;

    AdminPermission(String key) {
        this.key = key;
    }

    @JsonValue
    public String key() {
        return key;
    }
}
