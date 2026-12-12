package com.jexis.jexis_backend.card.application.useCases;

import com.jexis.jexis_backend.card.domain.entities.Card;
import com.jexis.jexis_backend.card.domain.enums.CardStatus;
import com.jexis.jexis_backend.card.infrastructure.CardRepository;
import java.util.Locale;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class GetAccountCardsUseCase {
    private final CardRepository repository;

    public Page<Card> execute(UUID accountId, UUID walletId, UUID cardholderId, int page, int pageSize,
            String search, CardStatus status, String brand, String type, String sortBy, String sortDirection) {
        return execute(accountId, null, walletId, cardholderId, page, pageSize, search, status, brand, type, sortBy,
                sortDirection);
    }

    public Page<Card> executeForUser(UUID accountId, UUID userId, int page, int pageSize,
            String search, String sortBy, String sortDirection) {
        return execute(accountId, userId, null, null, page, pageSize, search, null, null, null,
                sortBy, sortDirection);
    }

    Page<Card> execute(UUID accountId, UUID userId, UUID walletId, UUID cardholderId, int page, int pageSize,
            String search, CardStatus status, String brand, String type, String sortBy, String sortDirection) {
        Sort.Direction direction = sortDirection == null || sortDirection.isBlank()
                ? Sort.Direction.DESC
                : Sort.Direction.fromString(sortDirection);
        String property = switch (sortBy == null ? "" : sortBy.trim().toLowerCase(Locale.ROOT)) {
            case "last4" -> "last4";
            case "status" -> "status";
            case "brand" -> "brand";
            case "type" -> "type";
            case "cardholder" -> "cardHolder.name";
            case "wallet", "treasuryaccount" -> "treasuryAccount.name";
            default -> "createdAt";
        };
        var pageable = PageRequest.of(Math.max(0, page - 1), pageSize, Sort.by(direction, property, "id"));
        return repository.findAccountCardsWithFilters(pageable, accountId, userId, walletId, cardholderId,
                normalize(search), status, normalize(brand), normalize(type));
    }

    private String normalize(String value) {
        return value == null || value.isBlank() ? null : value.trim().toLowerCase(Locale.ROOT);
    }
}
