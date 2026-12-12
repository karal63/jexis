package com.jexis.jexis_backend.authorization.application.useCases;

import com.jexis.jexis_backend.authorization.domain.entities.Authorization;
import com.jexis.jexis_backend.authorization.domain.enums.AuthorizationStatus;
import com.jexis.jexis_backend.authorization.infrastructure.AuthorizationRepository;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class GetAccountAuthorizationsUseCase {
    private final AuthorizationRepository authorizationRepository;

    public Page<Authorization> execute(UUID accountId, int page, int pageSize, String search,
            Boolean approved, AuthorizationStatus status, String sortBy, String sortDirection) {
        return authorizationRepository.findAccountAuthorizationsWithFilters(accountId,
                AuthorizationListQuery.pageable(page, pageSize, sortBy, sortDirection),
                AuthorizationListQuery.normalizeSearch(search), approved, status);
    }
}
