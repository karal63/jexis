package com.jexis.jexis_backend.support;

import com.jexis.jexis_backend.admin.AdminPage;
import com.jexis.jexis_backend.auth.application.dto.AuthUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/admin/tickets")
@RequiredArgsConstructor
public class AdminTicketController {
    private final TicketService tickets;

    enum Queue { UNASSIGNED, MINE }
    record Seen(@NotNull @Positive Long revision) {}
    record Reply(@NotNull @Positive Long revision,
                 @NotBlank @Size(max = 4000) @Pattern(regexp = "[^\\x00]+") String message) {}
    record Change(@NotNull @Positive Long revision, @NotNull Ticket.Status status) {}

    @GetMapping
    @PreAuthorize("@adminAuthorization.has('TICKETS_QUEUE')")
    public AdminPage<TicketService.Summary> list(@AuthenticationPrincipal AuthUser agent,
            @RequestParam(defaultValue = "UNASSIGNED") Queue queue,
            @RequestParam(required = false) Ticket.Category category, @RequestParam(required = false) Ticket.Status status,
            @RequestParam(defaultValue = "false") boolean unread,
            @RequestHeader(value = "X-Jexis-Search", required = false) String search,
            @RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "20") int pageSize) {
        var scope = queue == Queue.MINE ? TicketService.Scope.MINE : TicketService.Scope.UNASSIGNED;
        return tickets.list(agent.id(), scope, category, status, unread, search, page, pageSize);
    }

    @GetMapping("/alerts")
    @PreAuthorize("@adminAuthorization.has('TICKETS_QUEUE')")
    public TicketService.Alerts alerts(@AuthenticationPrincipal AuthUser agent) {
        return tickets.alerts(agent.id(), true);
    }

    @GetMapping("/{id}")
    @PreAuthorize("@adminAuthorization.has('TICKETS_READ')")
    public TicketService.Conversation get(@AuthenticationPrincipal AuthUser agent, @PathVariable UUID id) {
        return tickets.get(agent.id(), id, true);
    }

    @PatchMapping("/{id}/read")
    @PreAuthorize("@adminAuthorization.has('TICKETS_READ')")
    public void read(@AuthenticationPrincipal AuthUser agent, @PathVariable UUID id, @Valid @RequestBody Seen seen) {
        tickets.read(agent.id(), id, true, seen.revision());
    }

    @PostMapping("/{id}/claim")
    @PreAuthorize("@adminAuthorization.has('TICKETS_CLAIM')")
    public void claim(@AuthenticationPrincipal AuthUser agent, @PathVariable UUID id) {
        tickets.claim(agent, id);
    }

    @PostMapping("/{id}/return")
    @PreAuthorize("@adminAuthorization.has('TICKETS_CLAIM')")
    public void release(@AuthenticationPrincipal AuthUser agent, @PathVariable UUID id, @Valid @RequestBody Seen seen) {
        tickets.release(agent.id(), id, seen.revision());
    }

    @PostMapping("/{id}/replies")
    @PreAuthorize("@adminAuthorization.has('TICKETS_REPLY')")
    public void respond(@AuthenticationPrincipal AuthUser agent, @PathVariable UUID id, @Valid @RequestBody Reply reply) {
        tickets.respond(agent.id(), id, reply.revision(), reply.message());
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("@adminAuthorization.has('TICKETS_STATUS')")
    public void change(@AuthenticationPrincipal AuthUser agent, @PathVariable UUID id, @Valid @RequestBody Change change) {
        tickets.change(agent.id(), id, change.revision(), change.status());
    }
}
