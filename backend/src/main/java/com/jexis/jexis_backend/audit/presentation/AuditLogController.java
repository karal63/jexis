package com.jexis.jexis_backend.audit.presentation;

import com.jexis.jexis_backend.audit.application.GetAccountAuditLogsUseCase;
import com.jexis.jexis_backend.audit.application.GetAccountAuditLogsUseCase.History;
import com.jexis.jexis_backend.audit.domain.AuditAction;
import com.jexis.jexis_backend.audit.domain.AuditLog;
import com.jexis.jexis_backend.common.web.error.ErrorResponse;
import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.method.annotation.HandlerMethodValidationException;

@RestController
@RequiredArgsConstructor
public class AuditLogController {
    private final GetAccountAuditLogsUseCase history;

    @GetMapping("/accounts/{accountId}/audit-logs")
    @PreAuthorize("@accountAuthorization.canViewAudit(authentication.principal.id(), #accountId)")
    public History list(@PathVariable UUID accountId,
            @RequestParam(required = false) UUID actorId,
            @RequestParam(required = false) AuditLog.ActorType actorType,
            @RequestParam(required = false) UUID resourceId,
            @RequestParam(required = false) AuditAction action,
            @RequestParam(required = false) AuditLog.ResourceType resourceType,
            @RequestParam(required = false) Instant from,
            @RequestParam(required = false) Instant to,
            @RequestParam(required = false) @Size(max = 512) String actor,
            @RequestParam(required = false) @Size(max = 512) String search,
            @RequestParam(defaultValue = "1") @Min(1) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int pageSize,
            @RequestParam(defaultValue = "desc") @Pattern(regexp = "(?i)asc|desc") String sortDirection) {
        if ((from != null && to != null && !from.isBefore(to)) || (long) (page - 1) * pageSize > Integer.MAX_VALUE) {
            throw new InvalidRangeException();
        }
        return history.execute(accountId, actorId, actorType, resourceId, action, resourceType, from, to, actor, search,
                page, pageSize, Sort.Direction.fromString(sortDirection));
    }

    private static class InvalidRangeException extends RuntimeException {}

    @ExceptionHandler({HandlerMethodValidationException.class, InvalidRangeException.class})
    public ResponseEntity<ErrorResponse> invalidQuery() {
        return ResponseEntity.badRequest().body(
                new ErrorResponse(400, "INVALID_QUERY", "Invalid pagination, date range or filter"));
    }
}
