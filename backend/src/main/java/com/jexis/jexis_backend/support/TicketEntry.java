package com.jexis.jexis_backend.support;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.Immutable;

@Entity
@Immutable
@Table(name = "support_entries")
@NoArgsConstructor(access = AccessLevel.PROTECTED)
class TicketEntry {
    @Id @GeneratedValue(strategy = GenerationType.UUID) private UUID id;
    private UUID ticketId;
    private long revision;
    private UUID authorId;
    @Enumerated(EnumType.STRING) private Ticket.Kind kind;
    @Enumerated(EnumType.STRING) private Ticket.Status status;
    @Column(length = 4000) private String body;
    private Instant createdAt;

    TicketEntry(UUID ticketId, long revision, UUID authorId, Ticket.Kind kind,
                Ticket.Status status, String body, Instant createdAt) {
        this.ticketId = ticketId;
        this.revision = revision;
        this.authorId = authorId;
        this.kind = kind;
        this.status = status;
        this.body = body;
        this.createdAt = createdAt;
    }

    record View(long revision, Ticket.Kind kind, Ticket.Status status, String body, Instant createdAt) {}

    View view() {
        return new View(revision, kind, status, body, createdAt);
    }
}
