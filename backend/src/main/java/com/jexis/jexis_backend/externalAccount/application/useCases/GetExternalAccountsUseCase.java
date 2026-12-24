package com.jexis.jexis_backend.externalAccount.application.useCases;

import com.jexis.jexis_backend.admin.AdminQuery;
import java.util.UUID;
import com.jexis.jexis_backend.externalAccount.domain.entities.ExternalAccount;
import com.jexis.jexis_backend.externalAccount.infrastructure.ExternalAccountRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class GetExternalAccountsUseCase {
    private final ExternalAccountRepository externalAccountRepository;

    public GetExternalAccountsUseCase(ExternalAccountRepository externalAccountRepository) {
        this.externalAccountRepository = externalAccountRepository;
    }

    public List<ExternalAccount> execute() {
        return externalAccountRepository.findAll().stream()
                .filter(externalAccount -> !externalAccount.isDeleted())
                .toList();
    }

    public Page<ExternalAccount> execute(int page, int pageSize,
            UUID accountId, UUID recordId,
            String search, Boolean isDefault, String sortBy,
            String sortDirection) {
        Pageable pageable = AdminQuery.page(page, pageSize,
                buildSort(sortBy, sortDirection).and(Sort.by("id")));
        return externalAccountRepository.findExternalAccountsWithFilters(pageable, accountId, recordId,
                AdminQuery.literal(search), isDefault);
    }

    private Sort buildSort(String sortBy, String sortDirection) {
        Sort.Direction direction = AdminQuery.direction(sortDirection);

        String property = switch (sortBy == null ? "" : sortBy.trim().toLowerCase()) {
            case "id" -> "id";
            case "bankname" -> "bankName";
            case "last4" -> "last4";
            case "country" -> "country";
            case "isdefault" -> "isDefault";
            case "createdat" -> "createdAt";
            default -> "createdAt";
        };

        return Sort.by(direction, property);
    }

}
