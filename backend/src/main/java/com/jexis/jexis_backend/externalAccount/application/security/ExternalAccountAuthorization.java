package com.jexis.jexis_backend.externalAccount.application.security;

import com.jexis.jexis_backend.account.application.security.AccountAuthorization;
import com.jexis.jexis_backend.externalAccount.application.useCases.GetExternalAccountUseCase;
import com.jexis.jexis_backend.externalAccount.domain.entities.ExternalAccount;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Component
@lombok.RequiredArgsConstructor
public class ExternalAccountAuthorization {
    private final AccountAuthorization accountAuthorization;
    private final GetExternalAccountUseCase getExternalAccountUseCase;

    public boolean canView(UUID userId, UUID externalAccountId) {
        ExternalAccount externalAccount = getExternalAccountUseCase.execute(externalAccountId);
        return canViewAccountExternalAccounts(userId, externalAccount.getAccount().getId());
    }

    public boolean canViewAccountExternalAccounts(UUID userId, UUID accountId) {
        return accountAuthorization.isOwner(userId, accountId);
    }
}
