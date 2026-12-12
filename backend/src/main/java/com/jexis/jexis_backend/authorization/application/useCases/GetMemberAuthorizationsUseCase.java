package com.jexis.jexis_backend.authorization.application.useCases;

import com.jexis.jexis_backend.authorization.domain.entities.Authorization;
import com.jexis.jexis_backend.authorization.domain.enums.AuthorizationStatus;
import com.jexis.jexis_backend.authorization.infrastructure.AuthorizationRepository;
import org.springframework.data.domain.Page;
import org.springframework.stereotype.Service;

import java.util.UUID;
import com.jexis.jexis_backend.member.application.useCases.GetMemberUseCase;

@Service
public class GetMemberAuthorizationsUseCase {
    private final AuthorizationRepository authorizationRepository;
    private final GetMemberUseCase getMemberUseCase;

    public GetMemberAuthorizationsUseCase(AuthorizationRepository authorizationRepository, GetMemberUseCase getMemberUseCase) {
        this.getMemberUseCase = getMemberUseCase;
        this.authorizationRepository = authorizationRepository;
    }

    public Page<Authorization> execute(UUID accountId, UUID memberId, int page, int pageSize, String search, Boolean approved, AuthorizationStatus status, String sortBy, String sortDirection) {
        UUID userId = getMemberUseCase.execute(accountId, memberId).getUser().getId();
        return executeForUser(accountId, userId, page, pageSize, search, approved, status, sortBy, sortDirection);
    }

    public Page<Authorization> executeForUser(UUID accountId, UUID userId, int page, int pageSize,
            String search, Boolean approved, AuthorizationStatus status, String sortBy, String sortDirection) {
        return authorizationRepository.findMemberAuthorizationsWithFilters(accountId, userId,
                AuthorizationListQuery.pageable(page, pageSize, sortBy, sortDirection),
                AuthorizationListQuery.normalizeSearch(search), approved, status);
    }
}
