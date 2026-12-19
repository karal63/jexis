package com.jexis.jexis_backend.notification.presentation;

import com.jexis.jexis_backend.audit.domain.AuditAction;
import com.jexis.jexis_backend.audit.domain.AuditLog;
import com.jexis.jexis_backend.auth.application.dto.AuthUser;
import com.jexis.jexis_backend.common.web.error.ErrorResponse;
import com.jexis.jexis_backend.notification.application.NotificationInbox;
import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.method.annotation.HandlerMethodValidationException;

@RestController
@RequestMapping("/accounts/{accountId}/notifications")
@RequiredArgsConstructor
public class NotificationController {
    private final NotificationInbox inbox;
    public record Count(long count) {}

    @GetMapping
    public NotificationInbox.History list(@PathVariable UUID accountId, @AuthenticationPrincipal AuthUser user,
            @RequestParam(required = false) Boolean unread,
            @RequestParam(required = false) AuditAction action,
            @RequestParam(required = false) AuditLog.ResourceType resourceType,
            @RequestParam(required = false) Instant from, @RequestParam(required = false) Instant to,
            @RequestParam(required = false) @Size(max = 512) String search,
            @RequestParam(defaultValue = "1") @Min(1) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int pageSize,
            @RequestParam(defaultValue = "desc") @Pattern(regexp = "(?i)asc|desc") String sortDirection) {
        if ((from != null && to != null && !from.isBefore(to)) || (long) (page - 1) * pageSize > Integer.MAX_VALUE) {
            throw new InvalidRangeException();
        }
        var sort = Sort.by(Sort.Direction.fromString(sortDirection), "createdAt", "id");
        return inbox.list(accountId, user.id(), unread, action, resourceType, from, to, search,
                PageRequest.of(page - 1, pageSize, sort));
    }

    @GetMapping("/unread-count")
    public Count unread(@PathVariable UUID accountId, @AuthenticationPrincipal AuthUser user) {
        return new Count(inbox.unread(accountId, user.id()));
    }

    @PatchMapping("/{id}/read")
    public ResponseEntity<Void> read(@PathVariable UUID accountId, @PathVariable UUID id,
                                     @AuthenticationPrincipal AuthUser user) {
        return inbox.markRead(accountId, user.id(), id) ? ResponseEntity.noContent().build()
                : ResponseEntity.notFound().build();
    }

    @PatchMapping("/read-all")
    public ResponseEntity<Void> readAll(@PathVariable UUID accountId, @AuthenticationPrincipal AuthUser user) {
        inbox.markAllRead(accountId, user.id());
        return ResponseEntity.noContent().build();
    }

    private static class InvalidRangeException extends RuntimeException {}

    @ExceptionHandler({HandlerMethodValidationException.class, InvalidRangeException.class})
    public ResponseEntity<ErrorResponse> invalidQuery() {
        return ResponseEntity.badRequest().body(new ErrorResponse(400, "INVALID_QUERY", "Invalid notification filter"));
    }
}
