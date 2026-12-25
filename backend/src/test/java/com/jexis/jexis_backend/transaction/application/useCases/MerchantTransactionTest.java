package com.jexis.jexis_backend.transaction.application.useCases;

import com.jexis.jexis_backend.operations.StripeWebhooks;
import org.springframework.jdbc.core.simple.JdbcClient;
import com.jexis.jexis_backend.account.domain.entities.Account;
import com.jexis.jexis_backend.authorization.application.useCases.GetAuthorizationByStripeIdUseCase;
import com.jexis.jexis_backend.card.application.useCases.GetCardByStripeIdUseCase;
import com.jexis.jexis_backend.card.presentation.CardWebhookController;
import com.jexis.jexis_backend.card.domain.entities.Card;
import com.jexis.jexis_backend.card.domain.enums.CardStatus;
import com.jexis.jexis_backend.cardholder.domain.entities.CardHolder;
import com.jexis.jexis_backend.cardholder.domain.enums.CardHolderStatus;
import com.jexis.jexis_backend.authorization.domain.entities.Authorization;
import com.jexis.jexis_backend.card.application.useCases.SynchronizeCardUseCase;
import com.jexis.jexis_backend.common.dtoHelpers.DtoHelper;
import com.jexis.jexis_backend.common.logging.AsyncLogger;
import com.jexis.jexis_backend.dispute.infrastructure.DisputeRepository;
import com.jexis.jexis_backend.stripe.application.useCases.GetStripeDebitTransactionUseCase;
import com.jexis.jexis_backend.stripe.application.useCases.GetStripeTransactionUseCase;
import com.jexis.jexis_backend.transaction.domain.entities.Transaction;
import com.jexis.jexis_backend.transaction.domain.enums.*;
import com.jexis.jexis_backend.transaction.infrastructure.TransactionRepository;
import com.jexis.jexis_backend.user.application.useCases.GetPaymentMethodUseCase;
import com.jexis.jexis_backend.user.domain.entities.User;
import com.jexis.jexis_backend.wallet.application.useCases.GetWalletByFAIdUseCase;
import com.jexis.jexis_backend.wallet.application.useCases.SyncBalanceUseCase;
import com.jexis.jexis_backend.wallet.domain.entities.Wallet;
import com.stripe.Stripe;
import com.stripe.model.treasury.ReceivedDebit;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.HexFormat;
import java.util.Optional;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class MerchantTransactionTest {
    private final TransactionRepository repository = mock(TransactionRepository.class);
    private final SyncBalanceUseCase sync = mock(SyncBalanceUseCase.class);
    private final SynchronizeCardUseCase cards = mock(SynchronizeCardUseCase.class);
    private final AsyncLogger logger = mock(AsyncLogger.class);
    private final DisputeRepository disputes = mock(DisputeRepository.class);
    private final UpdateCardTransactionUseCase update = new UpdateCardTransactionUseCase(repository, disputes, logger, sync);
    private final DtoHelper mapper = new DtoHelper(mock(GetPaymentMethodUseCase.class));
    private final Account account = new Account();
    private final Wallet wallet = new Wallet("Expenses", "fa_test", account);

    MerchantTransactionTest() {
        account.setConnectAccountId("acct_test");
        account.setOwner(new User());
    }

    @ParameterizedTest
    @CsvSource({"-2000,eur", "-1000,usd", "-3000000000,jpy", "0,eur"})
    void createdWebhookPreservesOriginalUnitsAndSignInStorageAndResponses(long merchantAmount, String merchantCurrency) throws Exception {
        var debitLookup = mock(GetStripeDebitTransactionUseCase.class);
        var treasuryLookup = mock(GetStripeTransactionUseCase.class);
        var walletLookup = mock(GetWalletByFAIdUseCase.class);
        var receivedDebit = new ReceivedDebit();
        receivedDebit.setTransaction("tr_test");
        when(debitLookup.execute("acct_test", "rd_test")).thenReturn(receivedDebit);
        var treasuryTransaction = new com.stripe.model.treasury.Transaction();
        treasuryTransaction.setId("tr_test");
        treasuryTransaction.setFinancialAccount("fa_test");
        when(treasuryLookup.execute("acct_test", "tr_test")).thenReturn(treasuryTransaction);
        when(walletLookup.execute("fa_test")).thenReturn(wallet);
        var cardLookup = mock(GetCardByStripeIdUseCase.class);
        var holder = new CardHolder("ich_test", account, account.getOwner(), "Test", "Street", "City",
                "State", "US", "12345", CardHolderStatus.active);
        var card = new Card("ic_test", holder, wallet, account.getOwner(), "4242", CardStatus.active,
                "visa", "virtual", "usd", 2030L);
        when(cardLookup.executeForActivity("ic_test")).thenReturn(card);
        var create = new CreateCardTransactionUseCase(treasuryLookup, debitLookup, walletLookup, repository,
                cardLookup, mock(GetAuthorizationByStripeIdUseCase.class), sync);
        var controller = controller(create);
        String payload = event("created", "\"merchant_amount\":" + merchantAmount + ",\"merchant_currency\":\"" + merchantCurrency + "\",");
        assertThat(controller.handleWebhook(payload, signature(payload)).getStatusCode().value()).isEqualTo(200);
        var captor = ArgumentCaptor.forClass(Transaction.class);
        verify(repository).save(captor.capture());
        Transaction stored = captor.getValue();
        assertThat(stored.getAmount()).isEqualTo(-1000L);
        assertThat(stored.getCurrency()).isEqualTo("usd");
        assertThat(stored.getStripeCreatedAt()).isEqualTo(LocalDateTime.parse("2026-01-01T00:00:00"));
        assertThat(stored.getCard()).isSameAs(card);
        assertMerchantValues(stored, merchantAmount, merchantCurrency);
    }

    @Test void partialRefundUsesReceivedCreditAndLinksToTheOriginalAuthorizationOnce() throws Exception {
        var card = new Card();
        card.setStripeCardId("ic_test");
        card.setTreasuryAccount(wallet);
        var auth = new Authorization();
        auth.setCard(card);
        auth.setWallet(wallet);
        var cardLookup = mock(GetCardByStripeIdUseCase.class);
        var authLookup = mock(GetAuthorizationByStripeIdUseCase.class);
        var walletLookup = mock(GetWalletByFAIdUseCase.class);
        var treasuryLookup = mock(GetStripeTransactionUseCase.class);
        var debitLookup = mock(GetStripeDebitTransactionUseCase.class);
        var treasury = new com.stripe.model.treasury.Transaction();
        treasury.setId("tr_refund");
        treasury.setFinancialAccount("fa_test");
        when(treasuryLookup.forReceivedCredit("acct_test","rc_test")).thenReturn(treasury);
        when(cardLookup.executeForActivity("ic_test")).thenReturn(card);
        when(walletLookup.execute("fa_test")).thenReturn(wallet);
        when(authLookup.execute("ia_test")).thenReturn(auth);
        var controller = controller(new CreateCardTransactionUseCase(treasuryLookup, debitLookup, walletLookup,
                repository, cardLookup, authLookup, sync));
        String payload = event("created", "\"type\":\"refund\",\"authorization\":\"ia_test\",")
                .replace("-1000", "250").replace("received_debit","received_credit").replace("rd_test","rc_test");
        controller.handleWebhook(payload, signature(payload));
        var captor = ArgumentCaptor.forClass(Transaction.class);
        verify(repository).save(captor.capture());
        var refund = captor.getValue();
        assertThat(refund.getAmount()).isEqualTo(250L);
        assertThat(refund.getType()).isEqualTo(TransactionType.CARD_REFUND);
        assertThat(refund.getDirection()).isEqualTo(TransactionDirection.CREDIT);
        assertThat(refund.getAuthorization()).isSameAs(auth);
        when(repository.findByStripeObjectId("ipi_test")).thenReturn(Optional.of(refund));
        controller.handleWebhook(payload, signature(payload));
        verify(repository, times(1)).save(any());
        verifyNoInteractions(debitLookup);
        verify(sync).execute("acct_test","fa_test");
    }

    @Test void updatedWebhookRefreshesBothAmountsAndCurrencies() throws Exception {
        var stored = existingTransaction();
        when(repository.findByStripeObjectId("ipi_test")).thenReturn(Optional.of(stored));
        String payload = event("updated", "\"merchant_amount\":-2500,\"merchant_currency\":\"pln\",");
        var controller = controller(mock(CreateCardTransactionUseCase.class));
        assertThat(controller.handleWebhook(payload, signature(payload)).getStatusCode().value()).isEqualTo(200);
        verify(repository).save(stored);
        assertMerchantValues(stored, -2500L, "pln");
        assertThat(stored.getAmount()).isEqualTo(-1000L);
        assertThat(stored.getCurrency()).isEqualTo("usd");
    }

    @Test void missingMerchantFieldsDoNotEraseKnownValues() throws Exception {
        var stored = existingTransaction();
        when(repository.findByStripeObjectId("ipi_test")).thenReturn(Optional.of(stored));
        String payload = event("updated", "");
        var controller = controller(mock(CreateCardTransactionUseCase.class));
        controller.handleWebhook(payload, signature(payload));
        verify(repository).save(stored);
        assertMerchantValues(stored, -2000L, "eur");
    }

    @Test void historicalAndBankTransactionsExposeUnknownMerchantValuesWithoutGuessing() {
        var stored = new Transaction(wallet, "tr_bank", "ob_test", TransactionType.OUTBOUND_TRANSFER,
                1000L, "usd", TransactionStatus.COMPLETED, TransactionDirection.DEBIT);
        assertMerchantValues(stored, null, null);
    }

    private Transaction existingTransaction() {
        var stored = new Transaction(wallet, "tr_test", "ipi_test", TransactionType.CARD_TRANSACTION,
                -900L, "usd", TransactionStatus.COMPLETED, TransactionDirection.DEBIT);
        stored.setMerchantAmount(-2000L);
        stored.setMerchantCurrency("eur");
        return stored;
    }

    private void assertMerchantValues(Transaction stored, Long amount, String currency) {
        assertThat(stored.getMerchantAmount()).isEqualTo(amount);
        assertThat(stored.getMerchantCurrency()).isEqualTo(currency);
        var response = mapper.toTransactionDto(stored);
        var admin = mapper.toTransactionAdminDto(stored);
        assertThat(response.merchantAmount()).isEqualTo(amount);
        assertThat(response.merchantCurrency()).isEqualTo(currency);
        assertThat(admin.merchantAmount()).isEqualTo(amount);
        assertThat(admin.merchantCurrency()).isEqualTo(currency);
    }

    @Test void onlySignedCardChangesTriggerReconciliation() throws Exception {
        var controller = controller(mock(CreateCardTransactionUseCase.class));
        String payload = """
                {"id":"evt_card","object":"event","api_version":"%s","account":"acct_test",
                 "type":"issuing_card.updated","data":{"object":{
                   "id":"ic_test","object":"issuing.card","status":"inactive"
                }}}
                """.formatted(Stripe.API_VERSION);
        assertThat(controller.handleWebhook(payload, signature(payload + " ")).getStatusCode().value()).isEqualTo(400);
        verifyNoInteractions(cards);
        assertThat(controller.handleWebhook(payload, signature(payload)).getStatusCode().value()).isEqualTo(200);
        verify(cards).execute("acct_test", "ic_test");
    }

    private CardWebhookController controller(CreateCardTransactionUseCase create) {
        var controller = new CardWebhookController(new StripeWebhooks(mock(JdbcClient.class)), logger, create, update, cards);
        ReflectionTestUtils.setField(controller, "webhookSecret", "whsec_test");
        return controller;
    }

    private String event(String action, String merchantFields) {
        return """
                {"id":"evt_test","object":"event","api_version":"%s","account":"acct_test",
                 "type":"issuing_transaction.%s","data":{"object":{
                   "id":"ipi_test","object":"issuing.transaction","created":1767225600,"amount":-1000,"currency":"usd",
                   %s
                   "card":"ic_test","treasury":{"received_debit":"rd_test"},
                   "merchant_data":{"name":"Shop","category":"general_merchandise","city":"Paris","country":"FR"}
                }}}
                """.formatted(Stripe.API_VERSION, action, merchantFields);
    }

    private String signature(String payload) throws Exception {
        long timestamp = Instant.now().getEpochSecond();
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec("whsec_test".getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return "t=" + timestamp + ",v1=" + HexFormat.of().formatHex(
                mac.doFinal((timestamp + "." + payload).getBytes(StandardCharsets.UTF_8)));
    }
}
