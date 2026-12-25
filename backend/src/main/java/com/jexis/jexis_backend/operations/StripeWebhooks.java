package com.jexis.jexis_backend.operations;

import com.stripe.model.Event;
import com.stripe.exception.StripeException;
import com.stripe.net.Webhook;
import java.util.function.Function;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@Slf4j
public class StripeWebhooks {
    private final JdbcClient db;

    public <T> ResponseEntity<T> handle(String payload, String signature, String secret,
                                         Function<Event, ResponseEntity<T>> handler) {
        Event event;
        try {
            event = Webhook.constructEvent(payload, signature, secret);
        } catch (Exception invalid) {
            // Never store or trust identifiers supplied by an unauthenticated caller.
            return ResponseEntity.badRequest().build();
        }
        try {
            return handler.apply(event);
        } catch (RuntimeException failure) {
            failed(event, failure);
            throw failure;
        }
    }

    // Called after the failing service transaction unwinds. Keep the original Stripe
    // response even when monitoring is unavailable. Exceptions may contain credentials.
    public void failed(Event event, Exception failure) {
        String reason = failure.getClass().getSimpleName();
        if (failure.getCause() instanceof StripeException stripe) {
            reason = stripe.getClass().getSimpleName() + " (HTTP " + stripe.getStatusCode() + ")";
        }
        log.error("Stripe webhook processing failed: type={}, event={}, reason={}", event.getType(), event.getId(), reason);
        try {
            db.sql("""
                    INSERT INTO stripe_webhook_failures(event_id, event_type, reason)
                    VALUES (:id, :type, :reason)
                    """).param("id", event.getId()).param("type", event.getType()).param("reason", reason).update();
        } catch (RuntimeException unavailable) {
            log.error("Unable to record Stripe webhook failure");
        }
    }
}
