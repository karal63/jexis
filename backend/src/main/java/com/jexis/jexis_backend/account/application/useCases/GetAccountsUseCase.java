package com.jexis.jexis_backend.account.application.useCases;

import com.jexis.jexis_backend.account.domain.entities.Account;
import com.jexis.jexis_backend.account.domain.exception.AccountNotFoundException;
import com.jexis.jexis_backend.account.infrastructure.AccountRepository;
import com.jexis.jexis_backend.admin.AdminQuery;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class GetAccountsUseCase {
    private final AccountRepository repo;

    // Staff may investigate archived companies. Customer reads still use GetAccountUseCase.
    public Account detail(UUID id) {
        return repo.findById(id).orElseThrow(AccountNotFoundException::new);
    }

    public Page<Account> execute(int page, int pageSize, String search, Boolean deleted,
                                 String sortBy, String sortDirection) {
        String field = switch (sortBy == null ? "" : sortBy) {
            case "", "createdAt" -> "createdAt";
            case "firstName", "country", "email", "updatedAt" -> sortBy;
            default -> throw new AdminQuery.InvalidQuery();
        };
        var sort = Sort.by(AdminQuery.direction(sortDirection), field, "id");
        return repo.searchAll(AdminQuery.literal(search), deleted, AdminQuery.page(page, pageSize, sort));
    }
}
