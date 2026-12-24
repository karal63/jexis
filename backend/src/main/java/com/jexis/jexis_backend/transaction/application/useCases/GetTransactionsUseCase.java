package com.jexis.jexis_backend.transaction.application.useCases;

import com.jexis.jexis_backend.admin.AdminQuery;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;

import com.jexis.jexis_backend.transaction.domain.entities.Transaction;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionDirection;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionStatus;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionType;
import com.jexis.jexis_backend.transaction.infrastructure.TransactionRepository;

import java.util.List;
import java.util.UUID;

/**
 * GetTransactionsUseCase
 */
@Service
public class GetTransactionsUseCase {

    private final TransactionRepository repo;

    public GetTransactionsUseCase(TransactionRepository transactionRepository) {
        this.repo = transactionRepository;
    }

    public List<Transaction> execute() {
        return repo.findAll();
    }

    public Page<Transaction> execute(int page, int pageSize,
            UUID accountId, UUID recordId, UUID walletId, UUID cardId, UUID authorizationId,
            String search, TransactionType type, TransactionStatus status,
                                     TransactionDirection direction, String sortBy, String sortDirection) {
        Pageable pageable = AdminQuery.page(page, pageSize,
                buildSort(sortBy, sortDirection).and(Sort.by("id")));

        return repo.findTransactionsWithFilters(pageable, accountId, recordId, walletId, cardId, authorizationId,
                AdminQuery.literal(search), type, status, direction);
    }

    public Page<Transaction> executeForAccount(UUID accountId, UUID walletId, int page, int pageSize, String search,
                                               TransactionType type, TransactionStatus status, TransactionDirection direction,
                                               String sortBy, String sortDirection) {
        Pageable pageable = accountPage(page, pageSize, sortBy, sortDirection);
        return repo.findAccountTransactionsWithFilters(pageable, accountId, walletId, normalize(search), type, status, direction);
    }

    public Page<Transaction> executeForUser(UUID accountId, UUID userId, int page, int pageSize, String search,
                                            TransactionType type, TransactionStatus status, TransactionDirection direction,
                                            String sortBy, String sortDirection) {
        Pageable pageable = accountPage(page, pageSize, sortBy, sortDirection);
        return repo.findMemberTransactionsWithFilters(pageable, accountId, userId, normalize(search), type, status, direction);
    }

    private Pageable accountPage(int page, int pageSize, String sortBy, String sortDirection) {
        return PageRequest.of(page - 1, pageSize, buildSort(sortBy, sortDirection).and(Sort.by("id")));
    }

    private Sort buildSort(String sortBy, String sortDirection) {
        Sort.Direction direction = sortDirection == null || sortDirection.isBlank()
                ? Sort.Direction.DESC
                : Sort.Direction.fromString(sortDirection);

        String property = switch (sortBy == null ? "" : sortBy.trim().toLowerCase()) {
            case "amount" -> "amount";
            case "status" -> "status";
            case "type" -> "type";
            case "direction" -> "direction";
            case "bankname" -> "bankName";
            case "merchantname" -> "merchantName";
            default -> "createdAt";
        };

        return Sort.by(direction, property);
    }

    private String normalize(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
