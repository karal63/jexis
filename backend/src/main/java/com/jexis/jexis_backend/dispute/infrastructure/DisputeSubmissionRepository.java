package com.jexis.jexis_backend.dispute.infrastructure;

import com.jexis.jexis_backend.dispute.domain.entities.DisputeSubmission;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface DisputeSubmissionRepository extends JpaRepository<DisputeSubmission, UUID> {
    @Query("""
            SELECT s.transactionId FROM DisputeSubmission s
            WHERE s.nextAttemptAt <= :now AND s.errorCode IS NULL
            ORDER BY s.nextAttemptAt
            """)
    List<UUID> findDue(Instant now, Pageable page);
}
