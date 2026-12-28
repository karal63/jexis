package com.jexis.jexis_backend.admin;

import com.jexis.jexis_backend.user.domain.enums.UserRole;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;
import lombok.AccessLevel;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.Immutable;

@Entity
@Immutable
@Table(name = "admin_staff_changes")
@NoArgsConstructor(access = AccessLevel.PROTECTED)
class StaffChange {
    @Id private UUID id;
    private UUID actorId;
    private UUID targetId;
    private long revision;
    private String previousRoles;
    private String newRoles;
    private String reason;
    private Instant createdAt;

    StaffChange(UUID actor, UUID target, long revision, Set<UserRole> before, Set<UserRole> after, String reason) {
        this.id = UUID.randomUUID();
        this.actorId = actor;
        this.targetId = target;
        this.revision = revision;
        this.previousRoles = encode(before);
        this.newRoles = encode(after);
        this.reason = reason;
        this.createdAt = Instant.now();
    }

    private static String encode(Set<UserRole> roles) {
        return roles.stream().map(Enum::name).sorted().collect(Collectors.joining(","));
    }
}
