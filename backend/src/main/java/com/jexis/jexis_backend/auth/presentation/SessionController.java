package com.jexis.jexis_backend.auth.presentation;

import com.jexis.jexis_backend.auth.application.dto.AuthUser;
import com.jexis.jexis_backend.auth.application.dto.SessionResponse;
import com.jexis.jexis_backend.auth.application.security.AuthSessionService;
import com.jexis.jexis_backend.common.logging.AsyncLogger;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/me/sessions")
@RequiredArgsConstructor
public class SessionController {
    private final AuthSessionService sessions;
    private final AsyncLogger logger;

    @GetMapping
    public List<SessionResponse> list(@AuthenticationPrincipal AuthUser user) {
        return sessions.listActive(user);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> revoke(@AuthenticationPrincipal AuthUser user, @PathVariable UUID id,
            @RequestHeader(name = "X-Jexis-Action", defaultValue = "") String action) {
        requireSessionAction(action);
        if (sessions.revokeSession(user.id(), id)) {
            logger.info("AUTH", "Session revoked by user " + user.id());
        }
        // Unknown, foreign and already revoked sessions receive the same response.
        var response = ResponseEntity.noContent();
        if (id.equals(user.sessionId())) AuthController.clearSessionCookies(response);
        return response.build();
    }

    @DeleteMapping
    public ResponseEntity<Void> revokeAll(@AuthenticationPrincipal AuthUser user,
            @RequestHeader(name = "X-Jexis-Action", defaultValue = "") String action) {
        requireSessionAction(action);
        sessions.revokeAll(user.id());
        logger.info("AUTH", "All sessions revoked by user " + user.id());
        return AuthController.clearSessionCookies(ResponseEntity.noContent()).build();
    }

    // Cross-origin browsers cannot send this custom header without an allowed CORS preflight.
    private void requireSessionAction(String action) {
        if (!"revoke-session".equals(action)) throw new AccessDeniedException("Session action required");
    }
}
