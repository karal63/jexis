package com.jexis.jexis_backend.support;

import com.jexis.jexis_backend.admin.AdminPage;
import com.jexis.jexis_backend.auth.application.dto.AuthUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/support/tickets")
@RequiredArgsConstructor
public class CustomerTicketController {
    private final TicketService tickets;

    record Request(@NotNull Ticket.Category category,
                   @NotBlank @Size(max = 160) @Pattern(regexp = "[^\\x00\\r\\n]+") String subject,
                   @NotBlank @Size(max = 4000) @Pattern(regexp = "[^\\x00]+") String message) {}
    record Reply(@NotBlank @Size(max = 4000) @Pattern(regexp = "[^\\x00]+") String message) {}
    record Read(@NotNull @Positive Long revision) {}

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public TicketService.Reference create(@AuthenticationPrincipal AuthUser user, @Valid @RequestBody Request request) {
        return tickets.create(user.id(), request.category(), request.subject(), request.message());
    }

    @GetMapping
    public AdminPage<TicketService.Summary> list(@AuthenticationPrincipal AuthUser user,
            @RequestParam(required = false) Ticket.Category category, @RequestParam(required = false) Ticket.Status status,
            @RequestParam(defaultValue = "false") boolean unread,
            @RequestHeader(value = "X-Jexis-Search", required = false) String search,
            @RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "20") int pageSize) {
        return tickets.list(user.id(), TicketService.Scope.CUSTOMER, category, status, unread, search, page, pageSize);
    }

    @GetMapping("/alerts")
    public TicketService.Alerts alerts(@AuthenticationPrincipal AuthUser user) {
        return tickets.alerts(user.id(), false);
    }

    @GetMapping("/{id}")
    public TicketService.Conversation get(@AuthenticationPrincipal AuthUser user, @PathVariable UUID id) {
        return tickets.get(user.id(), id, false);
    }

    @PostMapping("/{id}/replies")
    public void reply(@AuthenticationPrincipal AuthUser user, @PathVariable UUID id, @Valid @RequestBody Reply reply) {
        tickets.reply(user.id(), id, reply.message());
    }

    @PatchMapping("/{id}/read")
    public void read(@AuthenticationPrincipal AuthUser user, @PathVariable UUID id, @Valid @RequestBody Read read) {
        tickets.read(user.id(), id, false, read.revision());
    }
}
