package com.jexis.jexis_backend.authorization.presentation;

import com.jexis.jexis_backend.operations.StripeWebhooks;
import org.springframework.jdbc.core.simple.JdbcClient;
import com.jexis.jexis_backend.account.application.useCases.*;
import com.jexis.jexis_backend.account.domain.entities.Account;
import com.jexis.jexis_backend.authorization.application.dto.CreateAuthorizationDto;
import com.jexis.jexis_backend.authorization.application.dto.UpdateAuthorizationDto;
import com.jexis.jexis_backend.authorization.application.useCases.*;
import com.jexis.jexis_backend.authorization.domain.enums.AuthorizationStatus;
import com.jexis.jexis_backend.card.application.useCases.GetCardByStripeIdUseCase;
import com.jexis.jexis_backend.card.domain.entities.Card;
import com.jexis.jexis_backend.card.domain.enums.CardStatus;
import com.jexis.jexis_backend.card.domain.exceptions.CardNotFoundException;
import com.jexis.jexis_backend.card.infrastructure.CardRepository;
import com.jexis.jexis_backend.cardholder.domain.entities.CardHolder;
import com.jexis.jexis_backend.cardholder.infrastructure.CardHolderRepository;
import com.jexis.jexis_backend.common.logging.AsyncLogger;
import com.jexis.jexis_backend.member.infrastructure.MemberRepository;
import com.jexis.jexis_backend.subscription.application.useCases.GetEffectiveSubscriptionEntitlementsUseCase;
import com.jexis.jexis_backend.subscription.domain.entities.Subscription;
import com.jexis.jexis_backend.subscription.domain.enums.SubscriptionStatus;
import com.jexis.jexis_backend.subscription.infrastructure.SubscriptionRepository;
import com.jexis.jexis_backend.wallet.application.useCases.SyncBalanceUseCase;
import com.jexis.jexis_backend.wallet.domain.entities.Wallet;
import com.jexis.jexis_backend.wallet.infrastructure.WalletRepository;
import com.stripe.Stripe;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.test.util.ReflectionTestUtils;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthorizationWebhookControllerTest {
    private static final String SECRET = "whsec_test";
    @Mock GetCardByStripeIdUseCase cards;
    @Mock SubscriptionRepository subscriptions;
    @Mock GetEffectiveSubscriptionEntitlementsUseCase entitlements;
    @Mock CardRepository cardRepository;
    @Mock CreateAuthorizationUseCase createAuthorization;
    @Mock UpdateAuthorizationUseCase updateAuthorization;
    private AuthorizationWebhookController controller;
    private final UUID accountId = UUID.randomUUID();
    private Card card;

    @BeforeEach
    void setup() {
        var checker = new CheckAccountResourceLimitUseCase(mock(GetAccountUseCase.class), subscriptions,
                entitlements, cardRepository, mock(MemberRepository.class), mock(CardHolderRepository.class),
                mock(WalletRepository.class));
        controller = new AuthorizationWebhookController(new StripeWebhooks(mock(JdbcClient.class)), mock(AsyncLogger.class), createAuthorization,
                updateAuthorization, mock(SyncBalanceUseCase.class),
                new CheckAuthorizationEligibilityUseCase(cards, checker));
        ReflectionTestUtils.setField(controller, "webhookSecret", SECRET);
        var account = mock(Account.class);
        lenient().when(account.getId()).thenReturn(accountId);
        var holder = new CardHolder();
        holder.setAccount(account);
        var wallet = new Wallet("Test", "fa_test", account);
        card = new Card();
        card.setCardHolder(holder);
        card.setTreasuryAccount(wallet);
        card.setStatus(CardStatus.active);
    }

    @Test
    void approvesEligibleSubscriptionWithoutRecheckingCreationCapacity() throws Exception {
        when(cards.execute("ic_test")).thenReturn(card);
        when(subscriptions.findEligibleForResourceLimits(eq(accountId), any(),
                eq(List.of(SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING))))
                .thenReturn(List.of(new Subscription()));
        assertDecision(request("{\"id\":\"ic_test\"}"), true);
        verifyNoInteractions(entitlements, cardRepository, createAuthorization, updateAuthorization);
    }

    @Test
    void declinesMissingSubscriptionAndResumesAfterRecovery() throws Exception {
        when(cards.execute("ic_test")).thenReturn(card);
        when(subscriptions.findEligibleForResourceLimits(eq(accountId), any(), any()))
                .thenReturn(List.of(), List.of(new Subscription()));
        assertDecision(request("{\"id\":\"ic_test\"}"), false);
        assertDecision(request("{\"id\":\"ic_test\"}"), true);
    }

    @Test
    void declinesAmbiguousSubscriptions() throws Exception {
        when(cards.execute("ic_test")).thenReturn(card);
        when(subscriptions.findEligibleForResourceLimits(eq(accountId), any(), any()))
                .thenReturn(List.of(new Subscription(), new Subscription()));
        assertDecision(request("{\"id\":\"ic_test\"}"), false);
    }

    @Test
    void declinesUnknownCard() throws Exception {
        when(cards.execute("ic_test")).thenThrow(new CardNotFoundException());
        assertDecision(request("{\"id\":\"ic_test\"}"), false);
        verifyNoInteractions(subscriptions);
    }

    @Test
    void declinesDatabaseFailureExplicitly() throws Exception {
        when(cards.execute("ic_test")).thenReturn(card);
        when(subscriptions.findEligibleForResourceLimits(eq(accountId), any(), any()))
                .thenThrow(new IllegalStateException("Database unavailable"));
        assertDecision(request("{\"id\":\"ic_test\"}"), false);
    }

    @ParameterizedTest
    @ValueSource(strings = {"inactive", "canceled", "deleted", "replacing", "different_account"})
    void declinesUnusableCards(String state) throws Exception {
        switch (state) {
            case "inactive" -> card.setStatus(CardStatus.inactive);
            case "canceled" -> card.setStatus(CardStatus.canceled);
            case "deleted" -> card.setIsDeleted(true);
            case "replacing" -> card.setReplacementPending(true);
            case "different_account" -> {
                Account otherAccount = mock(Account.class);
                when(otherAccount.getId()).thenReturn(UUID.randomUUID());
                card.getTreasuryAccount().setAccount(otherAccount);
            }
        }
        when(cards.execute("ic_test")).thenReturn(card);
        assertDecision(request("{\"id\":\"ic_test\"}"), false);
        verifyNoInteractions(subscriptions);
    }

    @ParameterizedTest
    @ValueSource(strings = {"null", "{}", "{\"id\":\"\"}"})
    void declinesMissingCardData(String json) throws Exception {
        assertDecision(request(json), false);
        verifyNoInteractions(cards, subscriptions);
    }

    @Test
    void declinesUndeserializableSignedEvent() throws Exception {
        assertDecision(request("{\"id\":\"ic_test\"}").replace(Stripe.API_VERSION, "2017-01-27"), false);
        verifyNoInteractions(cards, subscriptions);
    }

    @Test
    void rejectsInvalidSignatureBeforeCheckingEligibility() {
        var response = controller.handleWebhook(request("{\"id\":\"ic_test\"}"), "t=0,v1=invalid");
        assertThat(response.getStatusCode().value()).isEqualTo(400);
        verifyNoInteractions(cards, subscriptions);
    }

    @Test
    void expiredAuthorizationsReleaseTheLocalHold() throws Exception {
        String payload = """
                {"object":"event","api_version":"%s","type":"issuing_authorization.updated",
                 "data":{"object":{"id":"iauth_test","object":"issuing.authorization","approved":true,
                   "amount":3000,"status":"expired","merchant_data":{}}}}
                """.formatted(Stripe.API_VERSION);
        assertThat(controller.handleWebhook(payload, signature(payload)).getStatusCode().value()).isEqualTo(200);
        verify(updateAuthorization).execute(new UpdateAuthorizationDto("iauth_test", true, 3000L,
                AuthorizationStatus.CLOSED, null, null, null, null, null));
    }

    @ParameterizedTest
    @ValueSource(strings = {"created", "updated"})
    void readsTheMostRecentDeclineReasonFromAuthorizationEvents(String eventType) throws Exception {
        String payload = """
                {"object":"event","api_version":"%s","type":"issuing_authorization.%s",
                 "data":{"object":{"id":"iauth_test","object":"issuing.authorization","approved":false,
                   "amount":3000,"status":"closed","currency":"usd","merchant_data":{},
                   "card":{"id":"ic_test","financial_account":"fa_test"},
                   "request_history":[
                     {"approved":false,"created":10,"reason":"verification_failed"},
                     {"approved":false,"created":5,"reason":"insufficient_funds"},
                     {"approved":true,"created":7,"reason":"webhook_approved"}
                   ]}}}
                """.formatted(Stripe.API_VERSION, eventType);
        assertThat(controller.handleWebhook(payload, signature(payload)).getStatusCode().value()).isEqualTo(200);
        if (eventType.equals("created")) {
            verify(createAuthorization).execute(new CreateAuthorizationDto("fa_test", "iauth_test", "ic_test", false,
                    3000L, "usd", AuthorizationStatus.CLOSED, null, null, null, null, null, "verification_failed"));
        } else {
            verify(updateAuthorization).execute(new UpdateAuthorizationDto("iauth_test", false, 3000L,
                    AuthorizationStatus.CLOSED, null, null, null, null, "verification_failed"));
        }
    }

    private String request(String cardJson) {
        return "{\"id\":\"evt_test\",\"object\":\"event\",\"api_version\":\"" + Stripe.API_VERSION
                + "\",\"type\":\"issuing_authorization.request\",\"data\":{\"object\":{"
                + "\"id\":\"iauth_test\",\"object\":\"issuing.authorization\",\"card\":" + cardJson + "}}}";
    }

    private String signature(String payload) throws Exception {
        long timestamp = Instant.now().getEpochSecond();
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        String signature = HexFormat.of().formatHex(mac.doFinal((timestamp + "." + payload).getBytes(StandardCharsets.UTF_8)));
        return "t=" + timestamp + ",v1=" + signature;
    }

    private void assertDecision(String payload, boolean approved) throws Exception {
        var response = controller.handleWebhook(payload, signature(payload));
        assertThat(response.getStatusCode().value()).isEqualTo(200);
        assertThat(response.getHeaders().getContentType()).isEqualTo(MediaType.APPLICATION_JSON);
        assertThat(response.getHeaders().getFirst("Stripe-Version")).isEqualTo("2026-06-24.dahlia");
        assertThat(response.getBody()).isEqualTo(Map.of("approved", approved));
    }
}
