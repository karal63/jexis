package com.jexis.jexis_backend.notification.domain;

import com.jexis.jexis_backend.audit.domain.AuditLog;
import com.jexis.jexis_backend.member.domain.entities.Member;
import com.jexis.jexis_backend.member.domain.enums.Role;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.EnumSet;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

@Entity
@Table(name = "notifications", uniqueConstraints = @UniqueConstraint(columnNames = {"recipient_id", "audit_log_id"}))
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Notification {
    public enum Audience {
        PERSONAL, MANAGEMENT, OWNER;

        public static EnumSet<Audience> visibleTo(Role role) {
            return switch (role) {
                case OWNER -> EnumSet.allOf(Audience.class);
                case ADMIN -> EnumSet.of(PERSONAL, MANAGEMENT);
                case MEMBER -> EnumSet.of(PERSONAL);
            };
        }
    }

    @Id @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @Column(name = "account_id", nullable = false)
    private UUID accountId;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "recipient_id")
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Member recipient;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "audit_log_id")
    private AuditLog event;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Audience audience;
    @Column(nullable = false)
    private Instant createdAt;
    private Instant readAt;

    public Notification(Member recipient, AuditLog event, Audience audience) {
        this.accountId = event.getAccountId();
        this.recipient = recipient;
        this.event = event;
        this.audience = audience;
        this.createdAt = event.getCreatedAt();
    }
}
