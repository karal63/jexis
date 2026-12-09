package com.jexis.jexis_backend.authorization.application.useCases;

import com.jexis.jexis_backend.authorization.domain.entities.Authorization;
import com.jexis.jexis_backend.authorization.domain.enums.AuthorizationStatus;
import com.jexis.jexis_backend.authorization.infrastructure.AuthorizationRepository;
import com.jexis.jexis_backend.card.application.useCases.GetCardUseCase;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class GetCardAuthorizationsUseCase {
    private final AuthorizationRepository authorizationRepository;
    private final GetCardUseCase getCard;

    public Page<Authorization> execute(UUID accountId, UUID cardId, int page, int pageSize,
            String search, Boolean approved, AuthorizationStatus status, String sortBy, String sortDirection) {
        getCard.execute(accountId, cardId);
        return authorizationRepository.findCardAuthorizationsWithFilters(accountId, cardId,
                AuthorizationListQuery.pageable(page, pageSize, sortBy, sortDirection),
                AuthorizationListQuery.normalizeSearch(search), approved, status);
    }
}
