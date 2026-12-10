package com.jexis.jexis_backend.account.application.useCases;

import com.stripe.StripeClient;
import com.stripe.model.StripeCollection;
import com.stripe.model.financialconnections.Account;
import com.stripe.net.RequestOptions;
import com.stripe.param.financialconnections.AccountListParams;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

class GetLinkedBankAccountsUseCaseTest {
    @Test
    void returnsAllStillLinkedBanksForTheRequestedConnectedAccount() throws Exception {
        var id = UUID.randomUUID();
        var accounts = mock(GetAccountUseCase.class);
        var connectedAccount = mock(com.jexis.jexis_backend.account.domain.entities.Account.class);
        when(accounts.execute(id)).thenReturn(connectedAccount);
        when(connectedAccount.getConnectAccountId()).thenReturn("acct_linked");
        var stripe = mock(StripeClient.class, RETURNS_DEEP_STUBS);
        var params = AccountListParams.builder()
                .setAccountHolder(AccountListParams.AccountHolder.builder().setAccount("acct_linked").build())
                .setLimit(100L)
                .build();
        var options = RequestOptions.builder().setStripeAccount("acct_linked").build();
        var page = spy(new StripeCollection<Account>());
        doReturn(List.of(bank("fca_1", "1116", "active"), bank("fca_2", "6789", "inactive"),
                bank("fca_3", "5559", "disconnected"))).when(page).autoPagingIterable();
        var connections = stripe.v1().financialConnections().accounts();
        when(connections.list(params, options)).thenReturn(page);

        assertThat(new GetLinkedBankAccountsUseCase(accounts, stripe).execute(id))
                .extracting(GetLinkedBankAccountsUseCase.LinkedBankAccount::last4)
                .containsExactly("1116", "6789");
        verify(connections).list(params, options);
    }

    private static Account bank(String id, String last4, String status) {
        var bank = new Account();
        bank.setId(id);
        bank.setInstitutionName("StripeBank");
        bank.setLast4(last4);
        bank.setStatus(status);
        return bank;
    }
}
