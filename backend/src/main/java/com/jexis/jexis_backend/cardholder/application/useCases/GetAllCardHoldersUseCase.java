package com.jexis.jexis_backend.cardholder.application.useCases;

import com.jexis.jexis_backend.admin.AdminQuery;
import java.util.UUID;
import java.util.List;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;

import com.jexis.jexis_backend.cardholder.domain.entities.CardHolder;
import com.jexis.jexis_backend.cardholder.domain.enums.CardHolderStatus;
import com.jexis.jexis_backend.cardholder.infrastructure.CardHolderRepository;

@Service
public class GetAllCardHoldersUseCase {
    private final CardHolderRepository repo;

    public GetAllCardHoldersUseCase(CardHolderRepository repo) {
        this.repo = repo;
    }

    public List<CardHolder> execute() {
        return repo.findAll();
    }

    public Page<CardHolder> execute(int page, int pageSize,
            UUID accountId, UUID recordId,
            String search, CardHolderStatus status, String sortBy,
            String sortDirection) {
        Pageable pageable = AdminQuery.page(page, pageSize,
                buildSort(sortBy, sortDirection).and(Sort.by("id")));
        return repo.findCardHoldersWithFilters(pageable, accountId, recordId,
                AdminQuery.literal(search), status);
    }

    private Sort buildSort(String sortBy, String sortDirection) {
        Sort.Direction direction = AdminQuery.direction(sortDirection);

        String property = switch (sortBy == null ? "" : sortBy.trim().toLowerCase()) {
            case "id" -> "id";
            case "name" -> "name";
            case "status" -> "status";
            default -> "createdAt";
        };

        return Sort.by(direction, property);
    }

}
