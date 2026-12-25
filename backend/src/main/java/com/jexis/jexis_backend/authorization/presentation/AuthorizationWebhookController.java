package com.jexis.jexis_backend.authorization.presentation;

import com.jexis.jexis_backend.authorization.application.dto.CreateAuthorizationDto;
import com.jexis.jexis_backend.authorization.application.dto.UpdateAuthorizationDto;
import com.jexis.jexis_backend.authorization.application.useCases.CreateAuthorizationUseCase;
import com.jexis.jexis_backend.authorization.application.useCases.CheckAuthorizationEligibilityUseCase;
import com.jexis.jexis_backend.authorization.application.useCases.UpdateAuthorizationUseCase;
import com.jexis.jexis_backend.authorization.domain.enums.AuthorizationStatus;
import com.jexis.jexis_backend.common.logging.AsyncLogger;
import com.jexis.jexis_backend.wallet.application.useCases.SyncBalanceUseCase;
import com.stripe.model.Event;
import com.stripe.model.StripeObject;
import com.stripe.model.issuing.Authorization;
import com.jexis.jexis_backend.operations.StripeWebhooks;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.Comparator;
import java.util.Map;

@RestController
@RequestMapping("/webhooks/authorizations")
public class AuthorizationWebhookController {
    private final StripeWebhooks webhooks;
    private final SyncBalanceUseCase syncBalanceUseCase;
    private final CheckAuthorizationEligibilityUseCase checkAuthorizationEligibility;
    @Value("${stripe.webhook.secret.authorization}")
    private String webhookSecret;
    private final AsyncLogger logger;
    private final CreateAuthorizationUseCase createAuthorizationUseCase;
    private final UpdateAuthorizationUseCase updateAuthorizationUseCase;

    public AuthorizationWebhookController(
            StripeWebhooks webhooks, AsyncLogger logger,
            CreateAuthorizationUseCase createAuthorizationUseCase,
            UpdateAuthorizationUseCase updateAuthorizationUseCase, SyncBalanceUseCase syncBalanceUseCase,
            CheckAuthorizationEligibilityUseCase checkAuthorizationEligibility) {
        this.checkAuthorizationEligibility = checkAuthorizationEligibility;
        this.webhooks = webhooks;
        this.logger = logger;
        this.createAuthorizationUseCase = createAuthorizationUseCase;
        this.updateAuthorizationUseCase = updateAuthorizationUseCase;
        this.syncBalanceUseCase = syncBalanceUseCase;
    }

    @PostMapping
    public ResponseEntity<?> handleWebhook(
            @RequestBody String payload,
            @RequestHeader("Stripe-Signature") String sigHeader
    ) {
        return webhooks.handle(payload, sigHeader, webhookSecret, this::process);
    }

    private ResponseEntity<?> process(Event event) {
        switch (event.getType()) {
            case "issuing_authorization.created":
                handleAuthorizationCreated(event);
                break;
            case "issuing_authorization.request":
                return handleAuthorizationRequest(event);
            case "issuing_authorization.updated":
                handleAuthorizationUpdated(event);
                break;
        }
        return ResponseEntity.ok().build();
    }

    private void handleAuthorizationCreated(Event event) {
        StripeObject object = event.getDataObjectDeserializer()
                .getObject().orElseThrow(() -> new IllegalStateException("Unable to deserialize object"));

        Authorization authorization = (Authorization) object;
        Long created = authorization.getCreated();

        CreateAuthorizationDto dto = new CreateAuthorizationDto(
                authorization.getCard().getFinancialAccount(),
                authorization.getId(),
                authorization.getCard().getId(),
                authorization.getApproved(),
                authorization.getAmount(),
                authorization.getCurrency(),
                mapAuthorizationStatus(authorization.getStatus()),
                created == null ? null : LocalDateTime.ofEpochSecond(created, 0, ZoneOffset.UTC),
                authorization.getMerchantData().getName(),
                authorization.getMerchantData().getCategory(),
                authorization.getMerchantData().getCity(),
                authorization.getMerchantData().getCountry(),
                declineReason(authorization)
        );

        createAuthorizationUseCase.execute(dto);
        logger.info("STRIPE", "Issuing authorization created");
    }

    private ResponseEntity<Map<String, Object>> handleAuthorizationRequest(Event event) {
        boolean approved = false;
        try {
            StripeObject object = event.getDataObjectDeserializer()
                    .getObject().orElseThrow(() -> new IllegalStateException("Unable to deserialize object"));
            Authorization authorization = (Authorization) object;
            approved = checkAuthorizationEligibility.execute(authorization.getCard().getId());
        } catch (Exception ex) {
            // A signed request that cannot be verified must receive an explicit decline.
            if (!(ex instanceof com.jexis.jexis_backend.common.web.error.DomainException)) webhooks.failed(event, ex);
        }
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_JSON)
                .header("Stripe-Version", "2026-06-24.dahlia")
                .body(Map.of("approved", approved));
    }

    private void handleAuthorizationUpdated(Event event) {
        StripeObject object = event.getDataObjectDeserializer()
                .getObject().orElseThrow(() -> new IllegalStateException("Unable to deserialize object"));

        Authorization authorization = (Authorization) object;

        UpdateAuthorizationDto dto = new UpdateAuthorizationDto(
                authorization.getId(),
                authorization.getApproved(),
                authorization.getAmount(),
                mapAuthorizationStatus(authorization.getStatus()),
                authorization.getMerchantData().getName(),
                authorization.getMerchantData().getCategory(),
                authorization.getMerchantData().getCity(),
                authorization.getMerchantData().getCountry(),
                declineReason(authorization)
        );

        updateAuthorizationUseCase.execute(dto);
        logger.info("STRIPE", "Issuing authorization updated");
    }

    private String declineReason(Authorization authorization) {
        if (!Boolean.FALSE.equals(authorization.getApproved()) || authorization.getRequestHistory() == null) {
            return null;
        }
        return authorization.getRequestHistory().stream()
                .filter(request -> Boolean.FALSE.equals(request.getApproved()))
                .filter(request -> request.getReason() != null && !request.getReason().isBlank())
                .max(Comparator.comparing(Authorization.RequestHistory::getCreated,
                        Comparator.nullsFirst(Comparator.naturalOrder())))
                .map(Authorization.RequestHistory::getReason)
                .orElse(null);
    }

    private AuthorizationStatus mapAuthorizationStatus(String stripeStatus) {
        if (stripeStatus == null) {
            return AuthorizationStatus.PENDING;
        }

        return switch (stripeStatus) {
            case "pending" -> AuthorizationStatus.PENDING;
            case "closed", "expired" -> AuthorizationStatus.CLOSED;
            case "reversed" -> AuthorizationStatus.REVERSED;
            default -> AuthorizationStatus.PENDING;
        };
    }
}
