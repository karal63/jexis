package com.jexis.jexis_backend.authorization.application.useCases;

import com.jexis.jexis_backend.admin.AdminQuery;
import java.util.UUID;
import com.jexis.jexis_backend.authorization.domain.entities.Authorization;
import com.jexis.jexis_backend.authorization.domain.enums.AuthorizationStatus;
import com.jexis.jexis_backend.authorization.infrastructure.AuthorizationRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class GetAuthorizationsUseCase {
    private final AuthorizationRepository authorizationRepository;

    public GetAuthorizationsUseCase(AuthorizationRepository authorizationRepository) {
        this.authorizationRepository = authorizationRepository;
    }

    public List<Authorization> execute() {
        return authorizationRepository.findAll();
    }

    public Page<Authorization> execute(int page, int pageSize,
            UUID accountId, UUID recordId, UUID walletId, UUID cardId,
            String search, Boolean approved, AuthorizationStatus status, String sortBy, String sortDirection) {
        Pageable pageable = AdminQuery.page(page, pageSize,
                buildSort(sortBy, sortDirection).and(Sort.by("id")));
        return authorizationRepository.findAuthorizationsWithFilters(pageable, accountId, recordId, walletId, cardId,
                AdminQuery.literal(search), approved, status);
    }

    private Sort buildSort(String sortBy, String sortDirection) {
        Sort.Direction direction = AdminQuery.direction(sortDirection);

        String property = switch (sortBy == null ? "" : sortBy.trim().toLowerCase()) {
            case "amount" -> "amount";
            case "status" -> "status";
            case "merchantname" -> "merchantName";
            case "merchantcategory" -> "merchantCategory";
            case "merchantcity" -> "merchantCity";
            case "merchantcountry" -> "merchantCountry";
            default -> "createdAt";
        };

        return Sort.by(direction, property);
    }
}
