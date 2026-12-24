package com.jexis.jexis_backend.card.presentation;

import com.jexis.jexis_backend.common.logging.AsyncLogger;
import com.jexis.jexis_backend.card.application.useCases.SynchronizeCardUseCase;
import com.jexis.jexis_backend.transaction.application.dto.CreateCardTransactionDto;
import com.jexis.jexis_backend.transaction.application.useCases.CreateCardTransactionUseCase;
import com.jexis.jexis_backend.transaction.application.useCases.UpdateCardTransactionUseCase;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionDirection;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionStatus;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionType;
import com.stripe.model.Event;
import com.stripe.model.issuing.Transaction;
import com.stripe.net.Webhook;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/webhooks/cards")
@RequiredArgsConstructor
public class CardWebhookController {
    @Value("${stripe.webhook.secret.card}")
    private String webhookSecret;
    private final AsyncLogger logger;
    private final CreateCardTransactionUseCase createCardTransactionUseCase;
    private final UpdateCardTransactionUseCase updateCardTransactionUseCase;
    private final SynchronizeCardUseCase synchronizeCard;

    @PostMapping
    public ResponseEntity<String> handleWebhook(
            @RequestBody String payload,
            @RequestHeader("Stripe-Signature") String sigHeader
    ) {
        Event event;

        try {
            event = Webhook.constructEvent(payload, sigHeader, this.webhookSecret);
        } catch (Exception ex) {
            return ResponseEntity.badRequest().body("invalid signature");
        }

        switch (event.getType()) {
            case "issuing_card.updated":
                var card = (com.stripe.model.issuing.Card) event.getDataObjectDeserializer().getObject().orElseThrow();
                synchronizeCard.execute(event.getAccount(), card.getId());
                break;
            case "issuing_transaction.created":
                Transaction transaction = (Transaction) event.getDataObjectDeserializer()
                        .getObject().orElseThrow(() -> new IllegalStateException("Unable to deserialize object"));
                Long created = transaction.getCreated();
                boolean refund = "refund".equals(transaction.getType());
                var treasury = transaction.getTreasury();
                String flowId = refund ? treasury.getReceivedCredit() : treasury.getReceivedDebit();

                CreateCardTransactionDto dto = new CreateCardTransactionDto(
                        event.getAccount(),
                        flowId,
                        transaction.getId(),
                        refund ? TransactionType.CARD_REFUND : TransactionType.CARD_TRANSACTION,
                        transaction.getAmount(),
                        transaction.getCurrency(),
                        transaction.getMerchantAmount(),
                        transaction.getMerchantCurrency(),
                        TransactionStatus.COMPLETED,
                        refund ? TransactionDirection.CREDIT : TransactionDirection.DEBIT,
                        created == null ? null : LocalDateTime.ofEpochSecond(created, 0, ZoneOffset.UTC),
                        transaction.getCard(),
                        transaction.getAuthorization(),
                        transaction.getMerchantData().getName(),
                        transaction.getMerchantData().getCategory(),
                        transaction.getMerchantData().getCity(),
                        transaction.getMerchantData().getCountry()
                );

                createCardTransactionUseCase.execute(dto);
                logger.info("STRIPE", "Issuing transaction created");
                break;
            case "issuing_transaction.updated":
                logger.info("STRIPE_WEBHOOK", "Issuing transaction update webhook arrived");
                Transaction updatedTransaction = (Transaction) event.getDataObjectDeserializer()
                        .getObject().orElseThrow(() -> new IllegalStateException("Unable to deserialize object"));

                updateCardTransactionUseCase.execute(updatedTransaction);

                break;
        }
        return ResponseEntity.ok("success");
    }
}
