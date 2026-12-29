package com.jexis.jexis_backend.user.infrastructure;

import java.util.Optional;
import java.util.UUID;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.Lock;
import jakarta.persistence.LockModeType;
import org.springframework.data.repository.query.Param;

import com.jexis.jexis_backend.user.domain.entities.User;
import com.jexis.jexis_backend.user.domain.enums.UserRole;

public interface UserRepository extends JpaRepository<User, UUID> {
    // A former staff account may need its remaining grants and sessions removed after archival.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from User u where u.id = :id")
    Optional<User> findForAccessUpdate(@Param("id") UUID id);

    // Serialize session creation/rotation against password changes and deletion.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from User u where u.id = :id and u.isDeleted = false")
    Optional<User> findForSessionUpdate(@Param("id") UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from User u where u.id = :id and u.isDeleted = false")
    Optional<User> findForBillingUpdate(@Param("id") UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from User u where u.email = :email and u.isDeleted = false")
    Optional<User> findForLogin(@Param("email") String email);

    @Query("""
            select u from User u where exists
                (select 1 from User staff join staff.roles r where staff.id = u.id and r in :roles)
            and (lower(u.publicId) like concat('%', :term, '%') escape '!'
                or lower(concat(u.firstName, ' ', u.lastName)) like concat('%', :term, '%') escape '!')
            """)
    Page<User> findStaff(java.util.Set<UserRole> roles, String term, Pageable page);

    Optional<User> findByPublicIdAndIsDeletedFalse(String publicId);

    Optional<User> findByEmailAndIsDeletedFalse(String email);

    Optional<User> findByEmailOrPhoneNumber(String email, String phoneNumber);

    boolean existsByPhoneNumberAndIdNot(String phoneNumber, UUID id);

    boolean existsByPhoneNumber(String phoneNumber);

    Optional<User> findByIdAndIsDeletedFalse(UUID id);

    Optional<User> findByEmail(String email);

    Optional<User> findByStripeCustomerId(String stripeCustomerId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<User> findByActivationTokenHashAndIsDeletedFalse(String token);

    @Query("""
            SELECT u FROM User u
            WHERE (
                CAST(:search AS text) IS NULL
                OR lower(CAST(u.id AS string)) LIKE concat('%', lower(CAST(:search AS text)), '%') ESCAPE '!'
                OR lower(u.publicId) LIKE concat('%', lower(CAST(:search AS text)), '%') ESCAPE '!'
                OR lower(concat(u.firstName, ' ', u.lastName)) LIKE concat('%', lower(CAST(:search AS text)), '%') ESCAPE '!'
                OR lower(u.lastName) LIKE concat('%', lower(CAST(:search AS text)), '%') ESCAPE '!'
                OR lower(u.email) LIKE concat('%', lower(CAST(:search AS text)), '%') ESCAPE '!'
                OR lower(u.phoneNumber) LIKE concat('%', lower(CAST(:search AS text)), '%') ESCAPE '!'
            )
            AND (:role IS NULL OR :role MEMBER OF u.roles)
            AND (:isActivated IS NULL OR u.isActivated = :isActivated)
            """)
    Page<User> findUsersWithFilters(
            Pageable pageable,
            @Param("search") String search,
            @Param("role") UserRole role,
            @Param("isActivated") Boolean isActivated);
}
