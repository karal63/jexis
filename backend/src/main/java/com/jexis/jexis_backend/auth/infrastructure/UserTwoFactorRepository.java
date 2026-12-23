package com.jexis.jexis_backend.auth.infrastructure;

import com.jexis.jexis_backend.auth.domain.entities.UserTwoFactor;
import java.util.Collection;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface UserTwoFactorRepository extends JpaRepository<UserTwoFactor, UUID> {
    @Query("select f.userId from UserTwoFactor f where f.userId in :userIds")
    Set<UUID> findEnabledUserIds(Collection<UUID> userIds);
}
