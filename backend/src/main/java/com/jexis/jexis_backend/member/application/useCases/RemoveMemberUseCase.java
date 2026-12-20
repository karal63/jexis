package com.jexis.jexis_backend.member.application.useCases;

import com.jexis.jexis_backend.audit.application.RecordAuditLogUseCase;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import lombok.RequiredArgsConstructor;

import com.jexis.jexis_backend.account.application.useCases.LockAccountUseCase;
import com.jexis.jexis_backend.card.application.useCases.DeleteCardUseCase;
import com.jexis.jexis_backend.card.infrastructure.CardRepository;
import com.jexis.jexis_backend.member.domain.entities.Member;
import com.jexis.jexis_backend.member.domain.exceptions.MemberNotFoundException;
import com.jexis.jexis_backend.member.domain.exceptions.ProtectedAccountOwnerException;
import com.jexis.jexis_backend.member.infrastructure.MemberRepository;

@Service
@RequiredArgsConstructor
public class RemoveMemberUseCase {
    private final RecordAuditLogUseCase audit;
    private final MemberRepository repo;
    private final CardRepository cards;
    private final DeleteCardUseCase deleteCard;
    private final LockAccountUseCase lockAccount;

    @Transactional
    public void execute(UUID accountId, UUID id) {
        // Card issuance and replacement use this same account lock.
        lockAccount.execute(accountId);
        Member member = repo.findByIdAndAccountId(id, accountId).orElseThrow(MemberNotFoundException::new);
        if (member.isAccountOwner()) throw new ProtectedAccountOwnerException();
        for (var card : cards.findByUserIdAndCardHolderAccountIdAndIsDeletedFalse(
                member.getUser().getId(), member.getAccount().getId())) {
            // Cancel at Stripe before removing membership; failures must abort removal.
            deleteCard.execute(card.getId());
        }
        audit.memberRemoved(member);
        repo.deleteById(id);
    }
}
