package com.jexis.jexis_backend.wallet.presentation;

import com.jexis.jexis_backend.operations.StripeWebhooks;
import org.springframework.jdbc.core.simple.JdbcClient;
import com.jexis.jexis_backend.common.logging.AsyncLogger;
import com.jexis.jexis_backend.transaction.application.useCases.SynchronizeReceivedCredit;
import com.jexis.jexis_backend.transaction.application.useCases.SynchronizeOutboundTransfer;
import com.jexis.jexis_backend.transaction.application.useCases.UpdateOutboundTransferExpectedArrivalDateUseCase;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionStatus;
import com.stripe.Stripe;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.HexFormat;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.doThrow;
import static org.mockito.ArgumentMatchers.same;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class WalletWebhookControllerTest {
    @Test
    void routesSignedBankReturnToOutboundTransferSynchronization() throws Exception {
        String secret = "whsec_wallet_test";
        SynchronizeOutboundTransfer synchronize = mock(SynchronizeOutboundTransfer.class);
        WalletWebhookController controller = new WalletWebhookController(new StripeWebhooks(mock(JdbcClient.class)), mock(AsyncLogger.class),
                mock(SynchronizeReceivedCredit.class),
                mock(UpdateOutboundTransferExpectedArrivalDateUseCase.class), synchronize);
        ReflectionTestUtils.setField(controller, "webhookSecret", secret);
        String payload = """
                {"id":"evt_return","object":"event","api_version":"%s","account":"acct_1",
                 "type":"treasury.outbound_transfer.returned","data":{"object":{
                    "id":"obt_1","object":"treasury.outbound_transfer","financial_account":"fa_1",
                    "status":"returned","transaction":"trxn_1"
                 }}}
                """.formatted(Stripe.API_VERSION);
        assertEquals(HttpStatus.OK, controller.handleWebhook(payload, sign(secret, payload))
                .getStatusCode());
        verify(synchronize).synchronize(eq("acct_1"), argThat(transfer -> "obt_1".equals(transfer.getId())
                && "fa_1".equals(transfer.getFinancialAccount())), eq(TransactionStatus.RETURNED));
    }

    @ParameterizedTest
    @ValueSource(strings = {"created", "succeeded", "failed"})
    void verifiesAndRoutesBankCredits(String type) throws Exception {
        String secret = "whsec_wallet_test";
        var credits = mock(SynchronizeReceivedCredit.class);
        var controller = new WalletWebhookController(new StripeWebhooks(mock(JdbcClient.class)), mock(AsyncLogger.class), credits, null, null);
        ReflectionTestUtils.setField(controller, "webhookSecret", secret);
        String payload = """
                {"id":"evt_credit","object":"event","api_version":"%s","account":"acct_1",
                 "type":"treasury.received_credit.%s","data":{"object":{
                    "id":"rc_1","object":"treasury.received_credit","financial_account":"fa_1",
                    "status":"%s","network":"ach","amount":100,"currency":"usd"
                 }}}
                """.formatted(Stripe.API_VERSION, type, type.equals("failed") ? "failed" : "succeeded");
        assertEquals(HttpStatus.BAD_REQUEST, controller.handleWebhook(payload, sign("wrong", payload)).getStatusCode());
        org.mockito.Mockito.verifyNoInteractions(credits);
        assertEquals(HttpStatus.OK, controller.handleWebhook(payload, sign(secret, payload)).getStatusCode());
        verify(credits).synchronize(eq("acct_1"), argThat(c -> "rc_1".equals(c.getId())
                && "fa_1".equals(c.getFinancialAccount()) && c.getAmount() == 100L));
    }

    @Test
    void reportsOnlyVerifiedProcessingFailuresAndRethrowsForStripeRetry() throws Exception {
        var db = mock(JdbcClient.class);
        var webhooks = spy(new StripeWebhooks(db));
        var payload = """
                {"id":"evt_test","type":"invoice.paid","object":"event"}
                """;
        var signature = sign("secret", payload);
        var failure = new IllegalStateException("private");
        assertEquals(HttpStatus.BAD_REQUEST, webhooks.handle(payload, signature, "wrong", event -> {
            throw failure;
        }).getStatusCode());
        verifyNoInteractions(db);
        // Even a monitoring database outage must preserve the processing error.
        doThrow(new IllegalStateException()).when(db).sql(org.mockito.ArgumentMatchers.anyString());
        assertThatThrownBy(() -> webhooks.handle(payload, signature, "secret", event -> {
            throw failure;
        })).isSameAs(failure);
        verify(webhooks).failed(argThat(event -> "evt_test".equals(event.getId())), same(failure));
    }

    private String sign(String secret, String payload) throws Exception {
        long timestamp = Instant.now().getEpochSecond();
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        String signature = HexFormat.of().formatHex(mac.doFinal(
                (timestamp + "." + payload).getBytes(StandardCharsets.UTF_8)));
        return "t=" + timestamp + ",v1=" + signature;
    }
}
