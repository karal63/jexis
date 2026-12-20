package com.jexis.jexis_backend.externalAccount.application.useCases;

import com.jexis.jexis_backend.audit.application.TransferAudit;
import com.jexis.jexis_backend.account.application.useCases.GetAccountByStripeIdUseCase;
import com.jexis.jexis_backend.account.application.useCases.GetAccountUseCase;
import com.jexis.jexis_backend.account.domain.entities.Account;
import com.jexis.jexis_backend.common.logging.AsyncLogger;
import com.jexis.jexis_backend.externalAccount.domain.entities.ExternalAccount;
import com.jexis.jexis_backend.externalAccount.infrastructure.ExternalAccountRepository;
import com.stripe.StripeClient;
import com.stripe.model.BankAccount;
import com.stripe.model.ExternalAccountCollection;
import com.stripe.net.RequestOptions;
import com.stripe.param.AccountExternalAccountListParams;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

class GetCurrentExternalBanksUseCaseTest {
    @Test
    void showsTheCurrentlyAttachedBankEvenWhenOnlyTheRemovedBankWasSyncedBefore() throws Exception {
        UUID accountId = UUID.randomUUID();
        Account account = mock(Account.class);
        when(account.getId()).thenReturn(accountId);
        when(account.getConnectAccountId()).thenReturn("acct_wallet");
        var accounts = mock(GetAccountUseCase.class);
        when(accounts.execute(accountId)).thenReturn(account);

        var stripe = mock(StripeClient.class, RETURNS_DEEP_STUBS);
        var externalAccounts = stripe.v1().accounts().externalAccounts();
        var params = AccountExternalAccountListParams.builder().setObject("bank_account").setLimit(100L).build();
        var options = RequestOptions.builder().setStripeAccount("acct_wallet").build();
        BankAccount attached = new BankAccount();
        attached.setId("ba_attached");
        attached.setBankName("Stripe Test Bank");
        attached.setLast4("5559");
        attached.setCountry("US");
        attached.setCurrency("usd");
        var result = mock(ExternalAccountCollection.class);
        when(externalAccounts.list("acct_wallet", params, options)).thenReturn(result);
        when(result.autoPagingIterable()).thenReturn(List.of(attached));

        var repo = mock(ExternalAccountRepository.class);
        var removed = new ExternalAccount(account, "ba_removed", "Stripe Test Bank", "6789", "US", "usd", false);
        when(repo.findByStripeExternalAccountId("ba_removed")).thenReturn(Optional.of(removed));
        when(repo.save(any(ExternalAccount.class))).thenAnswer(call -> {
            ExternalAccount bank = call.getArgument(0);
            bank.setId(UUID.randomUUID());
            return bank;
        });
        var entityManager = mock(EntityManager.class);
        var lock = mock(Query.class);
        when(entityManager.createNativeQuery(anyString())).thenReturn(lock);
        when(lock.setParameter(1, "ba_attached")).thenReturn(lock);
        var sync = new SynchronizeExternalAccountUseCase(repo, mock(AsyncLogger.class),
                mock(GetAccountByStripeIdUseCase.class), entityManager, mock(TransferAudit.class));

        var destinations = new GetCurrentExternalBanksUseCase(accounts, stripe, sync).execute(accountId);

        assertThat(destinations).singleElement().satisfies(bank -> {
            assertThat(bank.getLast4()).isEqualTo("5559");
            assertThat(bank.getStripeExternalAccountId()).isEqualTo("ba_attached");
            assertThat(bank.getId()).isNotNull();
        });
        verify(externalAccounts).list("acct_wallet", params, options);
        verify(repo, never()).findByStripeExternalAccountId("ba_removed");
    }
}
