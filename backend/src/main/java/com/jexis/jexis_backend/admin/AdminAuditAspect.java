package com.jexis.jexis_backend.admin;

import com.jexis.jexis_backend.admin.AdminAuthorization.Decision;
import com.jexis.jexis_backend.auth.infrastructure.security.StepUpAspect;
import com.jexis.jexis_backend.common.web.error.DomainException;
import com.jexis.jexis_backend.dispute.application.dto.CreateDisputeDto;
import com.jexis.jexis_backend.entitlement.domain.entities.Entitlement;
import com.jexis.jexis_backend.plan.domain.entities.Plan;
import com.jexis.jexis_backend.plan.domain.entities.Price;
import com.jexis.jexis_backend.user.application.dto.UserAdminResponseDto;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.aspectj.lang.reflect.MethodSignature;
import org.springframework.core.annotation.Order;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerMapping;

@Aspect
@Component
@Order(100) // Wrap method security, step-up and the underlying use-case transaction.
@RequiredArgsConstructor
public class AdminAuditAspect {
    private final HttpServletRequest request;
    private final HttpServletResponse response;
    private final AdminAuditStore store;

    @Around("@annotation(org.springframework.security.access.prepost.PreAuthorize)")
    public Object audit(ProceedingJoinPoint call) throws Throwable {
        Object result = null;
        Throwable failure = null;
        try {
            result = call.proceed();
            return result;
        } catch (Throwable ex) {
            failure = ex;
            throw ex;
        } finally {
            if (request.getAttribute(Decision.class.getName()) instanceof Decision decision) {
                record(call, decision, result, failure);
            }
        }
    }

    private void record(ProceedingJoinPoint call, Decision decision, Object result, Throwable failure) {
        UUID requestId = result instanceof AdminStaffController.Receipt receipt ? receipt.requestId() : UUID.randomUUID();
        response.setHeader("X-Request-Id", requestId.toString());
        String operation = call.getSignature().getDeclaringType().getSimpleName() + "." + call.getSignature().getName();
        UUID account = null;
        UUID target = null;
        String operatorReason = null;
        // Only allow typed identifiers. Never store raw paths, payloads, queries or exception messages.
        if (request.getAttribute(HandlerMapping.URI_TEMPLATE_VARIABLES_ATTRIBUTE) instanceof Map<?, ?> ids) {
            for (var entry : ids.entrySet()) {
                if ("accountId".equals(entry.getKey())) account = UUID.fromString(entry.getValue().toString());
                else target = UUID.fromString(entry.getValue().toString());
            }
        }
        // Directory filters are bound UUIDs too. Never inspect the raw search header.
        var names = ((MethodSignature) call.getSignature()).getParameterNames();
        var args = call.getArgs();
        for (int i = 0; i < args.length; i++) {
            if (names != null && args[i] instanceof UUID id) {
                if ("accountId".equals(names[i])) account = id;
                if ("recordId".equals(names[i]) || "userId".equals(names[i])) target = id;
                if (target == null && java.util.Set.of("walletId", "cardHolderId", "cardId", "externalAccountId",
                        "authorizationId", "transactionId", "commandId").contains(names[i])) target = id;
            }
            if (args[i] instanceof AdminStaffController.Change change && change.reason() != null)
                operatorReason = change.reason().name();
            if (args[i] instanceof AdminActionController.Reason selected) operatorReason = selected.name();
            if (args[i] instanceof AdminActionController.Confirmation confirmation)
                operatorReason = confirmation.reason().name();
            if (args[i] instanceof CreateDisputeDto draft) {
                account = draft.accountId();
                target = draft.transactionId();
            }
        }
        if (result instanceof UserAdminResponseDto user) target = user.id();
        if (result instanceof Entitlement entitlement) target = entitlement.getId();
        if (result instanceof Plan plan) target = plan.getId();
        if (result instanceof Price price) target = price.getId();

        String outcome = "SUCCESS";
        String reason = "AUTHORIZED";
        if (decision.denial() != null || failure instanceof AccessDeniedException) {
            outcome = "DENIED";
            reason = decision.denial() == null ? "ACCESS_DENIED" : decision.denial();
        } else if (failure instanceof StepUpAspect.Required) {
            outcome = "CHALLENGED";
            reason = "STEP_UP_REQUIRED";
        } else if (failure != null) {
            reason = failure instanceof DomainException domain ? domain.getCode() : "REQUEST_FAILED";
            // A timeout or local commit error can follow a successful provider update.
            boolean uncertain = decision.permission() == AdminPermission.CARDS_FREEZE
                    && ("CARD_FREEZE_UNCERTAIN".equals(reason) || "REQUEST_FAILED".equals(reason));
            if ("REQUEST_FAILED".equals(reason) && switch (decision.permission()) {
                case INVOICES_RETRY, SUBSCRIPTIONS_WRITE, PLANS_WRITE -> true;
                default -> false;
            }) uncertain = true;
            outcome = uncertain ? "UNCERTAIN" : "FAILED";
        } else if (result instanceof ResponseEntity<?> entity) {
            int status = entity.getStatusCode().value();
            if (status == 202) outcome = "ACCEPTED";
            if (status >= 400) outcome = "FAILED";
            reason = "HTTP_" + status;
        }
        store.append(new AdminAuditEvent(UUID.randomUUID(), requestId, decision.actor(), decision.permission().key(),
                operation, target, account, outcome, reason, operatorReason, Instant.now()));
    }
}
