package com.jexis.jexis_backend.member.application.useCases;

import com.jexis.jexis_backend.audit.application.RecordAuditLogUseCase;
import java.util.UUID;

import com.jexis.jexis_backend.account.application.useCases.LockAccountUseCase;
import com.jexis.jexis_backend.member.application.dto.EditMemberDisplayNameDto;
import com.jexis.jexis_backend.member.application.dto.EditMemberDto;
import com.jexis.jexis_backend.member.domain.entities.Member;
import com.jexis.jexis_backend.member.domain.exceptions.ProtectedAccountOwnerException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class EditMemberUseCase {
    private final RecordAuditLogUseCase audit;
    private final GetMemberUseCase getMember;
    private final LockAccountUseCase lockAccount;

    @Transactional
    public Member execute(UUID accountId, UUID memberId, EditMemberDto body) {
        lockAccount.execute(accountId);
        Member member = getMember.execute(accountId, memberId);
        if (member.isAccountOwner()) throw new ProtectedAccountOwnerException();

        audit.roleChanged(member, body.role());
        member.setRole(body.role());
        return member;
    }

    @Transactional
    public Member editDisplayName(UUID accountId, UUID memberId, EditMemberDisplayNameDto body) {
        lockAccount.execute(accountId);
        Member member = getMember.execute(accountId, memberId);
        audit.displayNameChanged(member, body.displayName());
        member.setDisplayName(body.displayName());
        return member;
    }
}
