package com.jexis.jexis_backend.auth.infrastructure.security;

import com.jexis.jexis_backend.auth.application.dto.AuthUser;
import com.jexis.jexis_backend.auth.application.security.StepUpService;
import com.jexis.jexis_backend.card.application.dto.EditCardDto;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Arrays;
import lombok.RequiredArgsConstructor;
import org.aspectj.lang.JoinPoint;
import org.aspectj.lang.annotation.*;
import org.springframework.core.annotation.Order;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

@Aspect
@Component
@Order(1000) // Run after Spring Security's @PreAuthorize checks.
@RequiredArgsConstructor
public class StepUpAspect {
    private final StepUpService stepUp;
    private final HttpServletRequest request;
    private final ObjectMapper json;

    public static class Required extends RuntimeException {
        public final StepUpService.Prompt prompt;
        public Required(StepUpService.Prompt prompt) { this.prompt = prompt; }
    }

    @Before("@annotation(policy)")
    public void authorize(JoinPoint call, RequireStepUp policy) {
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !(authentication.getPrincipal() instanceof AuthUser user))
            throw new AccessDeniedException("Session required");
        // Bind the resolved arguments, including path IDs, request parameters, body and idempotency key.
        var arguments = Arrays.stream(call.getArgs()).filter(arg -> !(arg instanceof AuthUser)).toList();
        if (policy.value() == StepUpService.Purpose.CHANGE_LIMITS &&
                arguments.stream().anyMatch(arg -> arg instanceof EditCardDto edit && edit.spendingLimits() == null))
            return;
        String operation = call.getSignature().toLongString() + json.writeValueAsString(arguments);
        var prompt = stepUp.authorize(user, policy.value(), operation, request.getHeader("X-Jexis-Proof"));
        if (prompt != null) throw new Required(prompt);
    }
}
