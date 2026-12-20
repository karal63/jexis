package com.jexis.jexis_backend.auth.infrastructure;

import com.jexis.jexis_backend.auth.domain.entities.UserTwoFactor;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserTwoFactorRepository extends JpaRepository<UserTwoFactor, UUID> {}
