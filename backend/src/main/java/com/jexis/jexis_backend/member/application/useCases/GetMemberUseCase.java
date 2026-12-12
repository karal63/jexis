package com.jexis.jexis_backend.member.application.useCases;

import java.util.Optional;
import java.util.UUID;

import org.springframework.stereotype.Service;

import com.jexis.jexis_backend.member.domain.entities.Member;
import com.jexis.jexis_backend.member.domain.exceptions.MemberNotFoundException;
import com.jexis.jexis_backend.member.infrastructure.MemberRepository;

@Service
public class GetMemberUseCase {
    private final MemberRepository repo;

    public GetMemberUseCase(MemberRepository repo) {
        this.repo = repo;
    }

    public Member execute(UUID id) {
        Member member = repo.findById(id).orElseThrow(() -> new MemberNotFoundException());
        return member;
    }
    public Member execute(UUID accountId, UUID memberId) {
        return repo.findByIdAndAccountId(memberId, accountId).orElseThrow(MemberNotFoundException::new);
    }

    public Optional<Member> findByAccountIdAndUserId(UUID accountId, UUID userId) {
        return repo.findByAccountIdAndUserId(accountId, userId);
    }
}
