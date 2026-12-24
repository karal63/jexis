package com.jexis.jexis_backend.account.infrastructure;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.jexis.jexis_backend.account.domain.entities.Account;

public interface AccountRepository extends JpaRepository<Account, UUID> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from Account a where a.id = :id and a.isDeleted = false")
    Optional<Account> findForResourceUpdate(@Param("id") UUID id);

    List<Account> findAllByOwnerIdAndIsDeletedFalse(UUID ownerId);

    Optional<Account> findByIdAndIsDeletedFalse(UUID id);

    Optional<Account> findByConnectAccountIdAndIsDeletedFalse(String connectAccountId);

    Optional<Account> findByConnectAccountId(String connectAccountId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from Account a where a.connectAccountId = :id and a.isDeleted = false")
    Optional<Account> lockByConnectId(@Param("id") String id);

    // Paging support
    Page<Account> findAllByIsDeletedFalse(Pageable pageable);

    Page<Account> findAllByOwnerIdAndIsDeletedFalse(UUID ownerId, Pageable pageable);

    @Query("""
            select a from Account a
            where (:deleted is null or a.isDeleted = :deleted) and (
                cast(:term as text) is null
                or cast(a.id as string) = :term
                or lower(a.connectAccountId) like concat('%', cast(:term as text), '%') escape '!'
                or lower(concat(coalesce(a.firstName, ''), ' ', coalesce(a.lastName, '')))
                    like concat('%', cast(:term as text), '%') escape '!'
                or lower(a.email) like concat('%', cast(:term as text), '%') escape '!'
                or lower(a.owner.email) like concat('%', cast(:term as text), '%') escape '!'
                or lower(concat(a.owner.firstName, ' ', a.owner.lastName))
                    like concat('%', cast(:term as text), '%') escape '!'
                or lower(a.owner.publicId) like concat('%', cast(:term as text), '%') escape '!'
                or cast(a.owner.id as string) = :term)
            """)
    Page<Account> searchAll(String term, Boolean deleted, Pageable pageable);

    @Query("select a from Account a where (coalesce(a.isDeleted, false) = false) and a.owner.id = :ownerId and (lower(a.firstName) like lower(concat('%', :search, '%')) or lower(a.lastName) like lower(concat('%', :search, '%')) or lower(a.email) like lower(concat('%', :search, '%'))) ")
    Page<Account> searchByOwner(@Param("ownerId") UUID ownerId, @Param("search") String search, Pageable pageable);

    @Query("""
                select m.account from Member m
                    where m.user.id = :userId
                        and (
                            :search is null
                            or lower(m.account.firstName) like lower(concat('%', CAST(:search AS text), '%')) 
                            or lower(m.account.lastName) like lower(concat('%', CAST(:search AS text), '%'))
                            or lower(m.account.email) like lower(concat('%', CAST(:search AS text), '%'))
                        ) and m.account.isDeleted = false
            """)
    Page<Account> searchAccountsByMember(
            @Param("userId") UUID userId,
            @Param("search") String search,
            Pageable pageable);
}
