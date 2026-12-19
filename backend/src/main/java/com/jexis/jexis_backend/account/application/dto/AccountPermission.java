package com.jexis.jexis_backend.account.application.dto;

import com.fasterxml.jackson.annotation.JsonValue;

public enum AccountPermission {
    MANAGE_SETTINGS("account.settings.manage"),
    MANAGE_SUBSCRIPTION("account.subscription.manage"),
    MANAGE_ONBOARDING("account.onboarding.manage"),
    MANAGE_MEMBERS("account.members.manage"),
    MANAGE_CARDS("account.cards.manage"),
    EDIT_MEMBER_ROLES("account.members.roles.edit"),
    VIEW_WALLETS("account.wallets.view"),
    VIEW_AUDIT("account.audit.view"),
    VIEW_AUTHORIZATIONS("account.authorizations.view"),
    MANAGE_WALLETS("account.wallets.manage"),
    MANAGE_CARDHOLDERS("account.cardholders.manage"),
    DELETE_ACCOUNT("account.delete");

    private final String value;
    AccountPermission(String value) { this.value = value; }
    @JsonValue public String value() { return value; }
}
