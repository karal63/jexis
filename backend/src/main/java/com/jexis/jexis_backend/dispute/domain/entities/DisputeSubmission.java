package com.jexis.jexis_backend.dispute.domain.entities;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "dispute_submissions")
@Getter
@Setter
@NoArgsConstructor
public class DisputeSubmission {
    @Id
    private UUID transactionId;

    private UUID operationId;
    private UUID filedBy;
    private Instant confirmedAt;
    private boolean submitRequested;
    private long amount;
    private String reason;

    @Column(columnDefinition = "text")
    private String evidence;

    private Instant nextAttemptAt;
    private Instant firstAttemptAt;
    private String errorCode;

    public DisputeSubmission(UUID transactionId) {
        this.transactionId = transactionId;
        this.operationId = UUID.randomUUID();
    }
}
