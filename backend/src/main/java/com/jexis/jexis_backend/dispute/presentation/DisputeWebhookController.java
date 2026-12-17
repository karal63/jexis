package com.jexis.jexis_backend.dispute.presentation;

import com.jexis.jexis_backend.dispute.application.useCases.SynchronizeDisputeUseCase;
import com.jexis.jexis_backend.wallet.application.useCases.SyncBalanceUseCase;
import com.stripe.model.Event;
import com.stripe.model.issuing.Dispute;
import com.stripe.net.Webhook;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequiredArgsConstructor
@RequestMapping("/webhooks/disputes")
public class DisputeWebhookController {
    private static final Set<String> EVENTS = Set.of("issuing_dispute.created", "issuing_dispute.updated",
            "issuing_dispute.submitted", "issuing_dispute.closed",
            "issuing_dispute.funds_reinstated", "issuing_dispute.funds_rescinded");

    private final SyncBalanceUseCase syncBalance;
    private final SynchronizeDisputeUseCase synchronize;

    @Value("${stripe.webhook.secret.dispute}")
    private String webhookSecret;

    @PostMapping
    public ResponseEntity<String> handleDisputeWebhook(@RequestBody String payload,
                                                       @RequestHeader("Stripe-Signature") String signature) {
        Event event;
        try {
            event = Webhook.constructEvent(payload, signature, webhookSecret);
        } catch (Exception ex) {
            return ResponseEntity.badRequest().body("invalid signature");
        }
        if (!EVENTS.contains(event.getType())) return ResponseEntity.ok("Success");

        var dispute = (Dispute) event.getDataObjectDeserializer().getObject().orElseThrow(
                () -> new IllegalStateException("Unable to deserialize Stripe dispute"));
        String funds = switch (event.getType()) {
            case "issuing_dispute.funds_reinstated" -> "REINSTATED";
            case "issuing_dispute.funds_rescinded" -> "RESCINDED";
            default -> null;
        };
        var wallet = synchronize.fromEvent(event.getAccount(), dispute, event.getCreated(), funds);
        if (funds != null) {
            wallet.ifPresent(reference -> syncBalance.execute(reference.connectedAccount(), reference.financialAccount()));
        }
        return ResponseEntity.ok("Success");
    }
}
