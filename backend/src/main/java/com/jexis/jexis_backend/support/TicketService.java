package com.jexis.jexis_backend.support;

import com.jexis.jexis_backend.admin.AdminPage;
import com.jexis.jexis_backend.admin.AdminQuery;
import com.jexis.jexis_backend.auth.application.dto.AuthUser;
import com.jexis.jexis_backend.auth.infrastructure.AuthSessionRepository;
import com.jexis.jexis_backend.user.domain.enums.UserRole;
import com.jexis.jexis_backend.user.infrastructure.UserRepository;
import jakarta.persistence.criteria.Predicate;
import java.time.Instant;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional
public class TicketService {
    private final TicketRepository tickets;
    private final TicketEntries entries;
    private final UserRepository users;
    private final AuthSessionRepository sessions;

    enum Scope { CUSTOMER, UNASSIGNED, MINE }
    record Summary(UUID id, Ticket.Category category, Ticket.Status status, String subject,
                   Instant createdAt, Instant updatedAt, boolean unread) {}
    record Conversation(Summary ticket, String requester, long revision, List<TicketEntry.View> entries) {}
    record Alerts(long unread, long unassigned) {}
    record Reference(UUID id) {}

    private Summary summary(Ticket ticket, Scope scope) {
        return new Summary(ticket.getId(), ticket.getCategory(), ticket.getStatus(),
                scope == Scope.UNASSIGNED ? null : ticket.getSubject(), ticket.getCreatedAt(), ticket.getUpdatedAt(),
                scope == Scope.CUSTOMER ? ticket.isCustomerUnread() : ticket.isAgentUnread());
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public AdminPage<Summary> list(UUID actor, Scope scope, Ticket.Category category, Ticket.Status status,
                                   boolean unread, String encoded, int page, int pageSize) {
        var paging = AdminQuery.page(page, pageSize, Sort.by(Sort.Direction.DESC, "updatedAt", "id"));
        String term = AdminQuery.literal(AdminQuery.search(encoded, null));
        Specification<Ticket> visible = (ticket, query, cb) -> {
            List<Predicate> filters = new ArrayList<>();
            switch (scope) {
                case CUSTOMER -> filters.add(cb.equal(ticket.get("requesterId"), actor));
                case MINE -> filters.add(cb.equal(ticket.get("assigneeId"), actor));
                case UNASSIGNED -> {
                    filters.add(cb.isNull(ticket.get("assigneeId")));
                    filters.add(cb.notEqual(ticket.get("requesterId"), actor));
                    filters.add(cb.notEqual(ticket.get("status"), Ticket.Status.RESOLVED));
                }
            }
            if (unread) filters.add(cb.isTrue(ticket.get(scope == Scope.CUSTOMER ? "customerUnread" : "agentUnread")));
            if (category != null) filters.add(cb.equal(ticket.get("category"), category));
            if (status != null) filters.add(cb.equal(ticket.get("status"), status));
            if (term != null) {
                String pattern = "%" + term + "%";
                String referencePattern = term.startsWith("#") ? term.substring(1) + "%" : pattern;
                var reference = cb.like(cb.lower(ticket.get("id").cast(String.class)), referencePattern, '!');
                // Subject matches would disclose private text even if the response omits it.
                filters.add(scope == Scope.UNASSIGNED ? reference :
                        cb.or(reference, cb.like(cb.lower(ticket.get("subject")), pattern, '!')));
            }
            return cb.and(filters.toArray(Predicate[]::new));
        };
        return AdminPage.of(tickets.findAll(visible, paging).map(ticket -> summary(ticket, scope)));
    }

    @Transactional(readOnly = true)
    public Alerts alerts(UUID actor, boolean agent) {
        if (!agent) return new Alerts(tickets.countByRequesterIdAndCustomerUnreadTrue(actor), 0);
        return new Alerts(tickets.countByAssigneeIdAndAgentUnreadTrue(actor),
                tickets.countByAssigneeIdIsNullAndRequesterIdNotAndStatusNot(actor, Ticket.Status.RESOLVED));
    }

    public Reference create(UUID actor, Ticket.Category category, String subject, String message) {
        var ticket = tickets.save(new Ticket(actor, category, subject));
        entries.save(ticket.customerReply(message));
        return new Reference(ticket.getId());
    }

    private Ticket require(Optional<Ticket> row, UUID actor, boolean agent) {
        return row.filter(t -> actor.equals(agent ? t.getAssigneeId() : t.getRequesterId()))
                .orElseThrow(Ticket.Unavailable::new);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Conversation get(UUID actor, UUID id, boolean agent) {
        var ticket = require(tickets.findById(id), actor, agent);
        var requester = agent ? users.findById(ticket.getRequesterId()).orElseThrow().getPublicId() : null;
        return new Conversation(summary(ticket, agent ? Scope.MINE : Scope.CUSTOMER), requester, ticket.getRevision(),
                entries.findByTicketIdOrderByRevision(id).stream().map(TicketEntry::view).toList());
    }

    public void read(UUID actor, UUID id, boolean agent, long revision) {
        require(tickets.lock(id), actor, agent).read(agent, revision);
    }

    public void reply(UUID actor, UUID id, String message) {
        entries.save(require(tickets.lock(id), actor, false).customerReply(message));
    }

    public void claim(AuthUser agent, UUID id) {
        // Use the same user-before-ticket lock order as role removal and MFA disablement.
        users.findForAccessUpdate(agent.id()).orElseThrow(Ticket.Unavailable::new);
        if (sessions.findPrincipal(agent.sessionId(), agent.id(), Instant.now()).stream()
                .noneMatch(row -> row.getRole() == UserRole.SUPPORT && row.getActivated()
                        && row.getTotpVerified() && row.getEnrolled()))
            throw new AccessDeniedException("Access changed");
        entries.save(tickets.lock(id).orElseThrow(Ticket.Unavailable::new).claim(agent.id()));
    }

    private Ticket assigned(UUID agent, UUID id, long revision) {
        var ticket = require(tickets.lock(id), agent, true);
        ticket.checkRevision(revision);
        return ticket;
    }

    public void release(UUID agent, UUID id, long revision) {
        var ticket = assigned(agent, id, revision);
        if (ticket.getStatus() == Ticket.Status.RESOLVED) throw new Ticket.Conflict();
        entries.save(ticket.release());
    }

    public void respond(UUID agent, UUID id, long revision, String message) {
        entries.save(assigned(agent, id, revision).respond(message));
    }

    public void change(UUID agent, UUID id, long revision, Ticket.Status status) {
        entries.save(assigned(agent, id, revision).change(status));
    }

    public void releaseAll(UUID agent) {
        for (var ticket : tickets.findByAssigneeIdOrderById(agent))
            entries.save(ticket.release());
    }
}
