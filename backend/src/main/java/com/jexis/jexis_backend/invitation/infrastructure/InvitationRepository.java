package com.jexis.jexis_backend.invitation.infrastructure;

import com.jexis.jexis_backend.invitation.domain.MemberInvitation;
import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.*;

public interface InvitationRepository extends JpaRepository<MemberInvitation, UUID> {
    Page<MemberInvitation> findByAccountIdAndId(UUID accountId, UUID id, Pageable page);
    List<MemberInvitation> findTop5ByEmailOrderByCreatedAtDescIdDesc(String email);

    Page<MemberInvitation> findByAccountIdAndEmailContainingOrderByCreatedAtDescIdDesc(UUID accountId, String email, Pageable page);

    @Query("""
            select i from MemberInvitation i join fetch i.account a where i.email = :email
            and i.status = PENDING and i.expiresAt > :now and a.isDeleted = false order by i.createdAt desc
            """)
    List<MemberInvitation> incoming(String email, Instant now);

    Optional<MemberInvitation> findByIdAndEmailAndAccountIsDeletedFalse(UUID id, String email);

    @Query("select i.account.id from MemberInvitation i where i.id = :id and i.email = :email and i.account.isDeleted = false")
    Optional<UUID> recipientAccount(UUID id, String email);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select i from MemberInvitation i where i.account.id = :accountId and i.email = :email and i.status = PENDING")
    Optional<MemberInvitation> pending(UUID accountId, String email);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<MemberInvitation> findByAccountIdAndId(UUID accountId, UUID id);

    @Query("select i.id from MemberInvitation i where i.status = PENDING and i.expiresAt <= :now order by i.expiresAt")
    List<UUID> due(Instant now, Pageable page);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select i from MemberInvitation i where i.id = :id")
    Optional<MemberInvitation> lockById(UUID id);
}
