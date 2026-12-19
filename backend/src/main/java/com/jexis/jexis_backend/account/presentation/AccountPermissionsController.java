package com.jexis.jexis_backend.account.presentation;

import com.jexis.jexis_backend.account.application.dto.AccountPermission;
import com.jexis.jexis_backend.account.application.security.AccountAuthorization;
import com.jexis.jexis_backend.auth.application.dto.AuthUser;
import com.jexis.jexis_backend.cardholder.application.security.CardHolderAuthorization;
import com.jexis.jexis_backend.member.application.security.MemberAuthorization;
import com.jexis.jexis_backend.wallet.application.security.WalletAuthorization;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequiredArgsConstructor
public class AccountPermissionsController {
    private final AccountAuthorization authorization;
    private final MemberAuthorization memberAuthorization;
    private final WalletAuthorization walletAuthorization;
    private final CardHolderAuthorization cardHolderAuthorization;

    @GetMapping("/accounts/{accountId}/permissions")
    @PreAuthorize("@accountAuthorization.canView(authentication.principal.id(), #accountId)")
    public List<AccountPermission> permissions(@PathVariable UUID accountId, @AuthenticationPrincipal AuthUser user) {
        List<AccountPermission> permissions = new ArrayList<>();
        if (authorization.isOwner(user.id(), accountId)) {
            permissions.add(AccountPermission.MANAGE_SETTINGS);
            permissions.add(AccountPermission.DELETE_ACCOUNT);
            permissions.add(AccountPermission.MANAGE_SUBSCRIPTION);
        }
        if (authorization.canEdit(user.id(), accountId)) {
            permissions.add(AccountPermission.MANAGE_ONBOARDING);
            permissions.add(AccountPermission.MANAGE_CARDS);
        }
        if (memberAuthorization.canManage(user.id(), accountId)) permissions.add(AccountPermission.MANAGE_MEMBERS);
        if (memberAuthorization.canEdit(user.id(), accountId)) permissions.add(AccountPermission.EDIT_MEMBER_ROLES);
        if (walletAuthorization.canView(user.id(), accountId)) permissions.add(AccountPermission.VIEW_WALLETS);
        if (authorization.canViewAuthorizations(user.id(), accountId)) permissions.add(AccountPermission.VIEW_AUTHORIZATIONS);
        if (authorization.canViewAudit(user.id(), accountId)) permissions.add(AccountPermission.VIEW_AUDIT);
        if (walletAuthorization.canCreate(user.id(), accountId)) permissions.add(AccountPermission.MANAGE_WALLETS);
        if (cardHolderAuthorization.canView(user.id(), accountId)) permissions.add(AccountPermission.MANAGE_CARDHOLDERS);
        return List.copyOf(permissions);
    }
}
