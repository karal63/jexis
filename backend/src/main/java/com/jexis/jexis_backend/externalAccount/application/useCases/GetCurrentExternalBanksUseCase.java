package com.jexis.jexis_backend.externalAccount.application.useCases;

import com.jexis.jexis_backend.account.application.useCases.GetAccountUseCase;
import com.jexis.jexis_backend.externalAccount.domain.entities.ExternalAccount;
import com.stripe.StripeClient;
import com.stripe.exception.StripeException;
import com.stripe.model.BankAccount;
import com.stripe.net.RequestOptions;
import com.stripe.param.AccountExternalAccountListParams;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class GetCurrentExternalBanksUseCase {
    private final GetAccountUseCase accounts;
    private final StripeClient stripe;
    private final SynchronizeExternalAccountUseCase synchronize;

    public List<ExternalAccount> execute(UUID accountId) throws StripeException {
        var account = accounts.execute(accountId);
        String connectId = account.getConnectAccountId();
        var params = AccountExternalAccountListParams.builder().setObject("bank_account").setLimit(100L).build();
        var options = RequestOptions.builder().setStripeAccount(connectId).build();
        var externalAccounts = stripe.v1().accounts().externalAccounts().list(connectId, params, options);

        List<BankAccount> stripeBanks = new ArrayList<>();
        for (var external : externalAccounts.autoPagingIterable()) {
            if (external instanceof BankAccount bank) stripeBanks.add(bank);
        }

        // A live listing supplies the destination IDs, including banks whose creation webhook was missed.
        return stripeBanks.stream()
                .flatMap(bank -> synchronize.execute(account, bank).stream())
                .toList();
    }
}
