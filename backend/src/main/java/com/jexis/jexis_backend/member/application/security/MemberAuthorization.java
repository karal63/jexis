package com.jexis.jexis_backend.member.application.security;

import java.util.UUID;

import com.jexis.jexis_backend.member.application.useCases.GetMemberUseCase;
import org.springframework.stereotype.Component;

import com.jexis.jexis_backend.member.application.useCases.CanAccessUseCase;
import com.jexis.jexis_backend.member.application.useCases.HasRoleUseCase;
import com.jexis.jexis_backend.member.domain.entities.Member;
import com.jexis.jexis_backend.member.domain.enums.Role;

@Component
public class MemberAuthorization {
    private final HasRoleUseCase hasRoleUseCase;
    private final CanAccessUseCase canAccessUseCase;
    private final GetMemberUseCase getMemberUseCase;

    public MemberAuthorization(HasRoleUseCase hasRoleUseCase,
                               CanAccessUseCase canAccessUseCase, GetMemberUseCase getMemberUseCase) {
        this.hasRoleUseCase = hasRoleUseCase;
        this.canAccessUseCase = canAccessUseCase;
        this.getMemberUseCase = getMemberUseCase;
    }

    public boolean canView(UUID userId, UUID accountId) {
        return canAccessUseCase.execute(userId, accountId);
    }

    public boolean canManage(UUID userId, UUID accountId) {
        return hasRoleUseCase.execute(userId, accountId, Role.OWNER)
                || hasRoleUseCase.execute(userId, accountId, Role.ADMIN);
    }

    public boolean canEdit(UUID userId, UUID accountId) {
        return hasRoleUseCase.execute(userId, accountId, Role.OWNER);
    }

    public boolean canDelete(UUID userId, UUID accountId, UUID memberId) {
        Member member = getMemberUseCase.execute(accountId, memberId);
        return canManage(userId, accountId) || userId.equals(member.getUser().getId());
    }
}
