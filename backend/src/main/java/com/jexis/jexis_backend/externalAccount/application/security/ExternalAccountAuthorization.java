package com.jexis.jexis_backend.externalAccount.application.security;

import com.jexis.jexis_backend.account.application.security.AccountAuthorization;
import com.jexis.jexis_backend.externalAccount.application.useCases.GetExternalAccountUseCase;
import com.jexis.jexis_backend.externalAccount.domain.entities.ExternalAccount;
import com.jexis.jexis_backend.user.application.security.UserAuthorization;
import com.jexis.jexis_backend.user.application.useCases.GetUserUseCase;
import com.jexis.jexis_backend.user.domain.entities.User;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Component
public class ExternalAccountAuthorization {
    private final AccountAuthorization accountAuthorization;
    private final GetExternalAccountUseCase getExternalAccountUseCase;
    private final GetUserUseCase getUserUseCase;
    private final UserAuthorization userAuthorization;

    public ExternalAccountAuthorization(
            AccountAuthorization accountAuthorization,
            GetExternalAccountUseCase getExternalAccountUseCase,
            GetUserUseCase getUserUseCase,
            UserAuthorization userAuthorization) {
        this.accountAuthorization = accountAuthorization;
        this.getExternalAccountUseCase = getExternalAccountUseCase;
        this.getUserUseCase = getUserUseCase;
        this.userAuthorization = userAuthorization;
    }

    public boolean canViewAll(UUID userId) {
        return isAdmin(userId);
    }

    public boolean canView(UUID userId, UUID externalAccountId) {
        ExternalAccount externalAccount = getExternalAccountUseCase.execute(externalAccountId);
        return canViewAccountExternalAccounts(userId, externalAccount.getAccount().getId());
    }

    public boolean canViewAccountExternalAccounts(UUID userId, UUID accountId) {
        return accountAuthorization.isOwner(userId, accountId);
    }

    private boolean isAdmin(UUID userId) {
        User user = getUserUseCase.execute(userId);
        return userAuthorization.isAdmin(user.getRoles());
    }
}
