package com.jexis.jexis_backend.transaction.application.useCases;

import com.jexis.jexis_backend.audit.application.TransferAudit;
import com.jexis.jexis_backend.account.domain.entities.Account;
import com.jexis.jexis_backend.transaction.domain.entities.Transaction;
import com.jexis.jexis_backend.transaction.domain.enums.*;
import com.jexis.jexis_backend.transaction.infrastructure.ReceivedCreditReconciliation;
import com.jexis.jexis_backend.transaction.infrastructure.TransactionRepository;
import com.jexis.jexis_backend.wallet.application.useCases.GetWalletByFAIdUseCase;
import com.jexis.jexis_backend.wallet.application.useCases.SyncBalanceUseCase;
import com.jexis.jexis_backend.wallet.domain.entities.Wallet;
import com.jexis.jexis_backend.wallet.domain.exceptions.WalletCurrencyException;
import com.jexis.jexis_backend.wallet.infrastructure.WalletRepository;
import com.stripe.StripeClient;
import com.stripe.model.StripeCollection;
import com.stripe.model.treasury.ReceivedCredit;
import com.stripe.net.RequestOptions;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.domain.SliceImpl;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class SynchronizeReceivedCreditTest {
    private final EntityManager em = mock(EntityManager.class);
    private final TransactionRepository repo = mock(TransactionRepository.class);
    private final GetWalletByFAIdUseCase wallets = mock(GetWalletByFAIdUseCase.class);
    private final SyncBalanceUseCase balances = mock(SyncBalanceUseCase.class);
    private final StripeClient stripe = mock(StripeClient.class, RETURNS_DEEP_STUBS);
    private final TransferAudit audit = mock(TransferAudit.class);
    private final SynchronizeReceivedCredit service = new SynchronizeReceivedCredit(em, repo, wallets, balances, stripe, audit);
    private final Wallet wallet = new Wallet("Operations", "fa_1", new Account());

    @BeforeEach
    void setUp() {
        var lock = mock(Query.class);
        when(em.createNativeQuery("SELECT pg_advisory_xact_lock(hashtext(?1))")).thenReturn(lock);
        when(lock.setParameter(1, "fa_1")).thenReturn(lock);
        wallet.setId(UUID.randomUUID());
        wallet.getAccount().setConnectAccountId("acct_1");
        when(wallets.execute("fa_1")).thenReturn(wallet);
    }

    private ReceivedCredit credit(String status) {
        var credit = new ReceivedCredit();
        credit.setId("rc_1");
        credit.setFinancialAccount("fa_1");
        credit.setStatus(status);
        credit.setNetwork("ach");
        credit.setCurrency("usd");
        credit.setAmount(5000000000L);
        credit.setCreated(Instant.now().getEpochSecond());
        return credit;
    }

    private Transaction save(ReceivedCredit credit) {
        service.synchronize("acct_1", credit);
        var captor = ArgumentCaptor.forClass(Transaction.class);
        verify(repo).save(captor.capture());
        verify(balances).execute("acct_1", "fa_1");
        var saved = captor.getValue();
        assertThat(saved.getWallet()).isSameAs(wallet);
        assertThat(saved.getDirection()).isEqualTo(TransactionDirection.CREDIT);
        assertThat(saved.getType()).isEqualTo(TransactionType.INBOUND_TRANSFER);
        assertThat(saved.getAmount()).isEqualTo(5000000000L);
        assertThat(saved.getStripeObjectId()).isEqualTo("rc_1");
        assertThat(saved.getCreatedAt()).isEqualTo(saved.getStripeCreatedAt()).isNotNull();
        return saved;
    }

    @Test
    void mapsWireAndIgnoresDuplicateDelivery() {
        var credit = credit("succeeded");
        credit.setNetwork("us_domestic_wire");
        credit.setTransaction("trxn_1");
        var bank = new ReceivedCredit.InitiatingPaymentMethodDetails.UsBankAccount();
        bank.setBankName("Example");
        bank.setLast4("0123");
        var details = new ReceivedCredit.InitiatingPaymentMethodDetails();
        details.setUsBankAccount(bank);
        credit.setInitiatingPaymentMethodDetails(details);
        var saved = save(credit);
        assertThat(saved.getPaymentMethod()).isEqualTo(PaymentMethod.DOMESTIC_WIRE);
        assertThat(saved.getStatus()).isEqualTo(TransactionStatus.COMPLETED);
        assertThat(saved.getStripeTransactionId()).isEqualTo("trxn_1");
        assertThat(saved.getBankName()).isEqualTo("Example");
        assertThat(saved.getBankAccountLast4()).isEqualTo("0123");
        when(repo.findByStripeObjectId("rc_1")).thenReturn(Optional.of(saved));
        service.synchronize("acct_1", credit);
        verify(repo, times(1)).save(any());
        verify(audit).statusChanged(saved, null);
        verifyNoMoreInteractions(balances, audit);
    }

    @Test
    void failedAchNeedsNeitherTransactionNorSenderDetails() {
        var saved = save(credit("failed"));
        assertThat(saved.getPaymentMethod()).isEqualTo(PaymentMethod.ACH);
        assertThat(saved.getStatus()).isEqualTo(TransactionStatus.FAILED);
        assertThat(saved.getStripeTransactionId()).isNull();
        assertThat(saved.getBankName()).isNull();
    }

    @Test
    void resolvesContradictorySnapshotsAgainstCurrentConnectedAccountCredit() throws Exception {
        var existing = save(credit("succeeded"));
        when(repo.findByStripeObjectId("rc_1")).thenReturn(Optional.of(existing));
        when(stripe.v1().treasury().receivedCredits().retrieve(eq("rc_1"),
                argThat((RequestOptions options) -> "acct_1".equals(options.getStripeAccount()))))
                .thenReturn(credit("failed"));
        service.synchronize("acct_1", credit("failed"));
        service.synchronize("acct_1", credit("succeeded"));
        assertThat(existing.getStatus()).isEqualTo(TransactionStatus.FAILED);
        verify(repo, times(2)).save(existing);
        verify(balances, times(2)).execute("acct_1", "fa_1");
    }

    @Test
    void rejectsWrongTenantCurrencyAndUnknownStatusAndExcludesCardRefunds() {
        var credit = credit("succeeded");
        assertThatThrownBy(() -> service.synchronize("acct_other", credit)).isInstanceOf(IllegalStateException.class);
        credit.setCurrency("eur");
        assertThatThrownBy(() -> service.synchronize("acct_1", credit)).isInstanceOf(WalletCurrencyException.class);
        assertThatThrownBy(() -> service.synchronize("acct_1", credit("unknown"))).isInstanceOf(IllegalArgumentException.class);
        credit.setNetwork("card");
        service.synchronize("acct_1", credit);
        verify(repo, never()).save(any());
        verifyNoInteractions(balances);
    }

    @Test
    void reconcilesMissedCreditsInTheLookbackWindow() throws Exception {
        var sources = mock(WalletRepository.class);
        var source = mock(WalletRepository.FundingWallet.class);
        when(source.getConnectId()).thenReturn("acct_1");
        when(source.getFinancialId()).thenReturn("fa_1");
        when(sources.findFundingWallets(any())).thenReturn(new SliceImpl<>(List.of(source)));
        var old = credit("failed");
        old.setCreated(0L);
        var result = new StripeCollection<ReceivedCredit>();
        result.setResponseGetter(mock(com.stripe.net.StripeResponseGetter.class));
        result.setData(List.of(credit("succeeded"), old));
        result.setHasMore(false);
        when(stripe.v1().treasury().receivedCredits().list(
                argThat(params -> "fa_1".equals(params.getFinancialAccount())),
                argThat(options -> "acct_1".equals(options.getStripeAccount())))).thenReturn(result);
        new ReceivedCreditReconciliation(sources, stripe, service).reconcile();
        verify(repo).save(argThat(t -> t.getStatus() == TransactionStatus.COMPLETED));
        verify(balances).execute("acct_1", "fa_1");
    }
}
