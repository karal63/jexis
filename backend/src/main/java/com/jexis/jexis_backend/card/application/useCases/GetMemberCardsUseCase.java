package com.jexis.jexis_backend.card.application.useCases;

import java.util.UUID;
import com.jexis.jexis_backend.member.application.useCases.GetMemberUseCase;

import org.springframework.data.domain.Page;
import org.springframework.stereotype.Service;

import com.jexis.jexis_backend.card.domain.entities.Card;
import com.jexis.jexis_backend.card.domain.enums.CardStatus;

@Service
public class GetMemberCardsUseCase {
    private final GetAccountCardsUseCase getAccountCardsUseCase;
    private final GetMemberUseCase getMemberUseCase;

    public GetMemberCardsUseCase(GetAccountCardsUseCase getAccountCardsUseCase, GetMemberUseCase getMemberUseCase) {
        this.getMemberUseCase = getMemberUseCase;
        this.getAccountCardsUseCase = getAccountCardsUseCase;
    }

    public Page<Card> execute(UUID accountId, UUID memberId, int page, int pageSize, String search, CardStatus status, String brand,
            String type, String sortBy, String sortDirection) {
        UUID userId = getMemberUseCase.execute(accountId, memberId).getUser().getId();
        return getAccountCardsUseCase.execute(accountId, userId, null, null, page, pageSize, search, status, brand, type,
                sortBy, sortDirection);
    }
}
