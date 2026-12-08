package com.jexis.jexis_backend.cardholder.application.useCases;

import java.util.List;
import java.util.Locale;
import java.util.UUID;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;

import com.jexis.jexis_backend.cardholder.domain.entities.CardHolder;
import com.jexis.jexis_backend.cardholder.domain.enums.CardHolderStatus;
import com.jexis.jexis_backend.cardholder.infrastructure.CardHolderRepository;

@Service
public class GetAccountCardHoldersUseCase {
    private final CardHolderRepository cardRepo;

    public GetAccountCardHoldersUseCase(CardHolderRepository cardRepo) {
        this.cardRepo = cardRepo;
    }

    public List<CardHolder> execute(UUID accountId) {
        return cardRepo.findAllByAccountIdAndIsDeletedFalse(accountId);
    }

    public Page<CardHolder> execute(UUID accountId, UUID walletId, int page, int pageSize, String search, CardHolderStatus status,
            String sortBy, String sortDirection) {
        Pageable pageable = PageRequest.of(Math.max(0, page - 1), pageSize, buildSort(sortBy, sortDirection));
        return cardRepo.findAccountCardHoldersWithFilters(accountId, walletId, pageable, normalize(search), status);
    }

    private Sort buildSort(String sortBy, String sortDirection) {
        Sort.Direction direction = sortDirection == null || sortDirection.isBlank()
                ? Sort.Direction.DESC
                : Sort.Direction.fromString(sortDirection);

        String field = sortBy == null ? "" : sortBy.trim().toLowerCase(Locale.ROOT);
        if ("member".equals(field)) return Sort.by(direction, "user.firstName", "user.lastName", "id");
        String property = switch (field) {
            case "id" -> "id";
            case "name" -> "name";
            case "status" -> "status";
            case "billingaddressline1" -> "billingAddressLine1";
            case "billingcity" -> "billingCity";
            case "billingstate" -> "billingState";
            case "billingcountry" -> "billingCountry";
            case "billingpostalcode" -> "billingPostalCode";
            default -> "createdAt";
        };

        return "id".equals(property) ? Sort.by(direction, property) : Sort.by(direction, property, "id");
    }

    private String normalize(String value) {
        return value == null || value.isBlank() ? null : value.trim().toLowerCase(Locale.ROOT);
    }
}
