package com.jexis.jexis_backend.wallet.presentation;

import com.jexis.jexis_backend.common.logging.AsyncLogger;
import com.jexis.jexis_backend.transaction.application.useCases.CreateBankTransactionUseCase;
import com.jexis.jexis_backend.transaction.application.useCases.SynchronizeOutboundTransfer;
import com.jexis.jexis_backend.transaction.application.useCases.UpdateOutboundTransferExpectedArrivalDateUseCase;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionStatus;
import com.stripe.Stripe;
import org.junit.jupiter.api.Test;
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

class WalletWebhookControllerTest {
    @Test
    void routesSignedBankReturnToOutboundTransferSynchronization() throws Exception {
        String secret = "whsec_wallet_test";
        SynchronizeOutboundTransfer synchronize = mock(SynchronizeOutboundTransfer.class);
        WalletWebhookController controller = new WalletWebhookController(mock(AsyncLogger.class),
                mock(CreateBankTransactionUseCase.class),
                mock(UpdateOutboundTransferExpectedArrivalDateUseCase.class), synchronize);
        ReflectionTestUtils.setField(controller, "webhookSecret", secret);
        String payload = """
                {"id":"evt_return","object":"event","api_version":"%s","account":"acct_1",
                 "type":"treasury.outbound_transfer.returned","data":{"object":{
                    "id":"obt_1","object":"treasury.outbound_transfer","financial_account":"fa_1",
                    "status":"returned","transaction":"trxn_1"
                 }}}
                """.formatted(Stripe.API_VERSION);
        long timestamp = Instant.now().getEpochSecond();
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        String signature = HexFormat.of().formatHex(mac.doFinal(
                (timestamp + "." + payload).getBytes(StandardCharsets.UTF_8)));

        assertEquals(HttpStatus.OK, controller.handleWebhook(payload, "t=" + timestamp + ",v1=" + signature)
                .getStatusCode());
        verify(synchronize).synchronize(eq("acct_1"), argThat(transfer -> "obt_1".equals(transfer.getId())
                && "fa_1".equals(transfer.getFinancialAccount())), eq(TransactionStatus.RETURNED));
    }
}
