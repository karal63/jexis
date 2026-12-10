package com.jexis.jexis_backend.account.application.useCases;

import com.stripe.StripeClient;
import com.stripe.exception.StripeException;
import com.stripe.net.RequestOptions;
import com.stripe.param.financialconnections.AccountListParams;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class GetLinkedBankAccountsUseCase {
    private final GetAccountUseCase accounts;
    private final StripeClient stripe;

    public List<LinkedBankAccount> execute(UUID accountId) throws StripeException {
        String connectId = accounts.execute(accountId).getConnectAccountId();
        var params = AccountListParams.builder()
                .setAccountHolder(AccountListParams.AccountHolder.builder().setAccount(connectId).build())
                .setLimit(100L)
                .build();
        var options = RequestOptions.builder().setStripeAccount(connectId).build();
        var linked = stripe.v1().financialConnections().accounts().list(params, options);

        List<LinkedBankAccount> banks = new ArrayList<>();
        for (var bank : linked.autoPagingIterable()) {
            if (!"disconnected".equals(bank.getStatus())) {
                banks.add(new LinkedBankAccount(bank.getId(), bank.getInstitutionName(),
                        bank.getDisplayName(), bank.getLast4(), bank.getStatus()));
            }
        }
        return banks;
    }

    public record LinkedBankAccount(String id, String institutionName, String displayName, String last4, String status) {}
}
