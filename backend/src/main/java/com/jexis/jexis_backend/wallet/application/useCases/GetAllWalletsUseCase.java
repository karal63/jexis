package com.jexis.jexis_backend.wallet.application.useCases;

import com.jexis.jexis_backend.admin.AdminQuery;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;

import com.jexis.jexis_backend.wallet.domain.entities.Wallet;
import com.jexis.jexis_backend.wallet.infrastructure.WalletRepository;

import java.util.List;

/**
 * GetAllWalletsUseCase
 */
@Service
public class GetAllWalletsUseCase {
    WalletRepository repo;

    public GetAllWalletsUseCase(WalletRepository repo) {
        this.repo = repo;
    }

    public List<Wallet> execute() {
        return repo.findAll();
    }

    public Page<Wallet> execute(int page, int pageSize,
            UUID accountId, UUID recordId,
            String search, String sortBy, String sortDirection) {
        Pageable pageable = AdminQuery.page(page, pageSize,
                buildSort(sortBy, sortDirection).and(Sort.by("id")));
        return repo.findWalletsWithFilters(pageable, accountId, recordId,
                AdminQuery.literal(search));
    }

    private Sort buildSort(String sortBy, String sortDirection) {
        Sort.Direction direction = AdminQuery.direction(sortDirection);

        String property = switch (sortBy == null ? "" : sortBy.trim().toLowerCase()) {
            case "name" -> "name";
            case "availablebalance", "balance" -> "availableBalance";
            default -> "createdAt";
        };

        return Sort.by(direction, property);
    }

}
