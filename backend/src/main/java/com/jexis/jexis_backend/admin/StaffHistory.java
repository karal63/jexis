package com.jexis.jexis_backend.admin;

import java.time.Instant;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

interface StaffHistory extends Repository<StaffChange, UUID> {
    record Entry(UUID id, UUID actorId, UUID targetId, long revision, String previousRoles, String newRoles,
                 String reason, Instant createdAt) {}

    @Query("select coalesce(max(c.revision), 0) from StaffChange c where c.targetId = :target")
    long revision(UUID target);
    Page<Entry> findAllBy(Pageable page);
    Page<Entry> findByTargetId(UUID targetId, Pageable page);
    StaffChange save(StaffChange entry);
}
