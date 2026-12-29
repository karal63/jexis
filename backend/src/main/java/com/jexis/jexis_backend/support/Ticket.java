package com.jexis.jexis_backend.support;

import static com.jexis.jexis_backend.support.Ticket.Status.*;

import com.jexis.jexis_backend.common.web.error.DomainException;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "support_tickets")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
class Ticket {
    enum Category { ACCOUNT, CARDS, PAYMENTS, BILLING, TECHNICAL, OTHER }
    enum Status { OPEN, IN_PROGRESS, WAITING_FOR_CUSTOMER, RESOLVED, REOPENED }
    enum Kind { CUSTOMER, SUPPORT, CLAIMED, RETURNED, STATUS }

    @Id @GeneratedValue(strategy = GenerationType.UUID) private UUID id;
    private UUID requesterId;
    private UUID assigneeId;
    private String subject;
    @Enumerated(EnumType.STRING) private Category category;
    @Enumerated(EnumType.STRING) private Status status;
    private Instant createdAt;
    private Instant updatedAt;
    private long revision;
    private boolean customerUnread;
    private boolean agentUnread;

    Ticket(UUID requesterId, Category category, String subject) {
        this.requesterId = requesterId;
        this.category = category;
        this.subject = subject.strip();
        this.status = OPEN;
        this.createdAt = Instant.now();
        this.updatedAt = createdAt;
    }

    static class Unavailable extends DomainException {
        Unavailable() { super(404, "TICKET_NOT_FOUND", "Ticket unavailable"); }
    }

    static class Conflict extends DomainException {
        Conflict() { super(409, "TICKET_CHANGED", "Refresh the ticket before continuing"); }
    }

    void checkRevision(long expected) {
        if (revision != expected) throw new Conflict();
    }

    TicketEntry claim(UUID agent) {
        if (requesterId.equals(agent)) throw new Unavailable();
        if (assigneeId != null || status == RESOLVED) throw new Conflict();
        assigneeId = agent;
        status = IN_PROGRESS;
        agentUnread = false;
        return append(agent, Kind.CLAIMED, null);
    }

    TicketEntry release() {
        var previous = assigneeId;
        assigneeId = null;
        agentUnread = false;
        if (status != RESOLVED && status != REOPENED) status = OPEN;
        return append(previous, Kind.RETURNED, null);
    }

    TicketEntry customerReply(String body) {
        if (status == RESOLVED) status = REOPENED;
        else if (status == WAITING_FOR_CUSTOMER) status = IN_PROGRESS;
        agentUnread = assigneeId != null;
        return append(requesterId, Kind.CUSTOMER, body);
    }

    TicketEntry respond(String body) {
        if (status == RESOLVED) throw new Conflict();
        status = WAITING_FOR_CUSTOMER;
        customerUnread = true;
        return append(assigneeId, Kind.SUPPORT, body);
    }

    TicketEntry change(Status next) {
        if (next == OPEN || next == status || (status == RESOLVED) != (next == REOPENED))
            throw new Conflict();
        status = next;
        customerUnread = true;
        return append(assigneeId, Kind.STATUS, null);
    }

    void read(boolean agent, long seen) {
        // Never acknowledge a reply that arrived after the reader loaded the conversation.
        if (revision != seen) return;
        if (agent) agentUnread = false;
        else customerUnread = false;
    }

    private TicketEntry append(UUID author, Kind kind, String body) {
        updatedAt = Instant.now();
        return new TicketEntry(id, ++revision, author, kind, status, body == null ? null : body.strip(), updatedAt);
    }
}
