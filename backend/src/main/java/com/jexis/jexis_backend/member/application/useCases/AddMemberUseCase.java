package com.jexis.jexis_backend.member.application.useCases;

import com.jexis.jexis_backend.audit.application.RecordAuditLogUseCase;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.jexis.jexis_backend.account.application.useCases.LockAccountUseCase;
import com.jexis.jexis_backend.account.application.useCases.CheckAccountResourceLimitUseCase;
import com.jexis.jexis_backend.account.domain.enums.AccountResource;
import com.jexis.jexis_backend.account.domain.exception.ResourceLimitException;

import com.jexis.jexis_backend.account.application.useCases.GetAccountUseCase;
import com.jexis.jexis_backend.account.domain.entities.Account;
import com.jexis.jexis_backend.member.application.dto.CreateMemberDto;
import com.jexis.jexis_backend.member.domain.entities.Member;
import com.jexis.jexis_backend.member.domain.exceptions.MemberExistsException;
import com.jexis.jexis_backend.member.infrastructure.MemberRepository;
import com.jexis.jexis_backend.user.application.useCases.GetUserUseCase;
import com.jexis.jexis_backend.user.domain.entities.User;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class AddMemberUseCase {
    private final RecordAuditLogUseCase audit;
    private final MemberRepository repo;
    private final GetAccountUseCase getAccountUseCase;
    private final GetUserUseCase getUserUseCase;
    private final LockAccountUseCase lockAccount;
    private final CheckAccountResourceLimitUseCase checkLimit;

    @Transactional
    public Member execute(CreateMemberDto body) {
        Result result = tryAdd(body);
        if (result.denial() != null)
            throw new ResourceLimitException(403, result.denial(), "Account resource limit check denied");
        return result.member();
    }

    public record Result(Member member, String denial) {}

    // A capacity denial can commit a management notification without committing a membership.
    @Transactional
    public Result tryAdd(CreateMemberDto body) {
        lockAccount.execute(body.accountId());
        User user = body.userId() == null
                ? getUserUseCase.findByPublicId(body.publicId())
                : getUserUseCase.execute(body.userId());
        repo.findByAccountIdAndUserId(body.accountId(), user.getId()).ifPresent(member -> {
            throw new MemberExistsException();
        });

        Account account = getAccountUseCase.execute(body.accountId());

        var capacity = checkLimit.execute(body.accountId(), AccountResource.MEMBERS, 1);
        if (!capacity.allowed()) return new Result(null, capacity.reason());

        Member member = new Member(account, user, body.role());
        Member savedMember = repo.save(member);
        audit.memberAdded(savedMember);
        return new Result(savedMember, null);
    }
}
