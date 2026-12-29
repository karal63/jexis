package com.jexis.jexis_backend.support;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.Repository;

interface TicketRepository extends JpaRepository<Ticket, UUID>, JpaSpecificationExecutor<Ticket> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from Ticket t where t.id = :id")
    Optional<Ticket> lock(UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    List<Ticket> findByAssigneeIdOrderById(UUID assigneeId);

    long countByRequesterIdAndCustomerUnreadTrue(UUID requesterId);
    long countByAssigneeIdAndAgentUnreadTrue(UUID assigneeId);
    long countByAssigneeIdIsNullAndRequesterIdNotAndStatusNot(UUID requesterId, Ticket.Status status);
}

interface TicketEntries extends Repository<TicketEntry, UUID> {
    TicketEntry save(TicketEntry entry);
    List<TicketEntry> findByTicketIdOrderByRevision(UUID ticketId);
}
