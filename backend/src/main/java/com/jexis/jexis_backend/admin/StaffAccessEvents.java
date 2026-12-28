package com.jexis.jexis_backend.admin;

import com.jexis.jexis_backend.auth.application.dto.AuthUser;
import com.jexis.jexis_backend.auth.infrastructure.AuthSessionRepository;
import java.io.IOException;
import java.time.Instant;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@RestController
@RequiredArgsConstructor
public class StaffAccessEvents {
    record Changed(UUID userId) {}
    private final AuthSessionRepository sessions;
    private final ConcurrentHashMap<UUID, Set<SseEmitter>> streams = new ConcurrentHashMap<>();

    // Only the signed-in operator can subscribe, and the stream never carries records or grants.
    @GetMapping("/admin/access-events")
    @PreAuthorize("@adminAuthorization.has('CONSOLE_ACCESS')")
    public SseEmitter subscribe(@AuthenticationPrincipal AuthUser actor) throws IOException {
        var stream = new SseEmitter(180_000L);
        Runnable cleanup = () -> streams.computeIfPresent(actor.id(), (id, current) -> {
            current.remove(stream);
            return current.isEmpty() ? null : current;
        });
        stream.onCompletion(cleanup);
        stream.onTimeout(() -> {
            cleanup.run();
            stream.complete();
        });
        stream.onError(error -> cleanup.run());
        streams.compute(actor.id(), (id, current) -> {
            if (current == null) current = ConcurrentHashMap.newKeySet();
            current.add(stream);
            return current;
        });
        // Cover a commit between authentication and stream registration.
        try {
            if (sessions.findPrincipal(actor.sessionId(), actor.id(), Instant.now()).isEmpty()) {
                cleanup.run();
                revoke(stream);
            } else {
                stream.send(SseEmitter.event().comment("ready"));
            }
            return stream;
        } catch (IOException | RuntimeException error) {
            cleanup.run();
            throw error;
        }
    }

    @TransactionalEventListener
    public void changed(Changed change) {
        var listeners = streams.remove(change.userId());
        if (listeners != null) listeners.forEach(this::revoke);
    }

    private void revoke(SseEmitter stream) {
        try {
            stream.send(SseEmitter.event().name("revoked").data("1"));
            stream.complete();
        } catch (IOException | IllegalStateException ignored) {
            // Disconnected tab. The database revocation applies to all subsequent requests.
        }
    }
}
