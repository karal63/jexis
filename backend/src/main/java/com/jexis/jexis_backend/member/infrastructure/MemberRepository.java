package com.jexis.jexis_backend.member.infrastructure;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.jexis.jexis_backend.member.domain.entities.Member;
import com.jexis.jexis_backend.member.domain.enums.Role;

public interface MemberRepository extends JpaRepository<Member, UUID> {
    interface Recipient {
        UUID getId();
        UUID getUserId();
        Role getRole();
    }

    @Query("""
            select m.id as id, m.user.id as userId, m.role as role from Member m
            where m.account.id = :accountId and (m.role in (Role.OWNER, Role.ADMIN) or m.id = :personal)
            """)
    List<Recipient> notificationRecipients(UUID accountId, UUID personal);

    @Query("""
            select m.id as id, m.user.id as userId, m.role as role from Member m
            where m.account.id = :accountId and m.user.id = :userId and m.account.isDeleted = false
            """)
    Optional<Recipient> inboxRecipient(UUID accountId, UUID userId);

    @Query("""
            select m.id from Member m, Card c where c.id = :cardId and c.cardHolder.account.id = :accountId
            and m.account.id = :accountId and m.user = c.user
            """)
    Optional<UUID> cardMember(UUID accountId, UUID cardId);

    @Query("""
            select m.id from Member m, CardHolder h where h.id = :holderId and h.account.id = :accountId
            and m.account.id = :accountId and m.user = h.user
            """)
    Optional<UUID> holderMember(UUID accountId, UUID holderId);

    List<Member> findAllByUserId(UUID userId);
    @Query("""
            select m.id as id, m.user.id as userId, m.role as role from Member m
            where m.account.id = :accountId and m.user.id in :userIds
            """)
    List<Recipient> membersForUsers(UUID accountId, List<UUID> userIds);

    boolean existsByAccountIdAndUserEmailIgnoreCase(UUID accountId, String email);
    long countByAccountId(UUID accountId);
    public List<Member> findAllByAccountId(UUID accountId);

    Optional<Member> findByIdAndAccountId(UUID id, UUID accountId);

    public Optional<Member> findByAccountIdAndUserId(UUID accountId, UUID userId);

    public Boolean existsByUserIdAndAccountId(UUID userId, UUID accountId);

    public boolean existsByUserIdAndAccountIdAndRole(UUID userId, UUID accountId, Role role);

    @Query("""
            SELECT m FROM Member m
            WHERE (:accountId IS NULL OR m.account.id = :accountId)
              AND (:recordId IS NULL OR m.id = :recordId)
              AND (:userId IS NULL OR m.user.id = :userId)
              AND (:role IS NULL OR m.role = :role)
              AND (cast(:search as text) IS NULL
                  OR cast(m.id as string) = :search OR cast(m.user.id as string) = :search
                  OR lower(m.displayName) LIKE concat('%', CAST(:search AS text), '%') ESCAPE '!'
                  OR lower(concat(m.user.firstName, ' ', m.user.lastName))
                        LIKE concat('%', CAST(:search AS text), '%') ESCAPE '!'
                  OR lower(m.user.email) LIKE concat('%', CAST(:search AS text), '%') ESCAPE '!'
                  OR lower(m.user.publicId) LIKE concat('%', CAST(:search AS text), '%') ESCAPE '!')
            """)
    Page<Member> findMembersWithFilters(Pageable pageable, String search, Role role, UUID accountId, UUID userId, UUID recordId);

    @Query("""
            SELECT m FROM Member m
            WHERE m.account.id = :accountId
              AND (
                  :search IS NULL
                  OR cast(m.id as string) LIKE concat('%', CAST(:search AS text), '%') ESCAPE '!'
                  OR lower(coalesce(m.displayName, trim(concat(m.user.firstName, ' ', m.user.lastName))))
                        LIKE concat('%', CAST(:search AS text), '%') ESCAPE '!'
                  OR lower(m.user.email) LIKE concat('%', CAST(:search AS text), '%') ESCAPE '!'
              )
              AND (:role IS NULL OR m.role = :role)
        """)
    Page<Member> findAccountMembersWithFilters(
            Pageable pageable,
            @Param("accountId") UUID accountId,
            @Param("search") String search,
            @Param("role") Role role);
}
