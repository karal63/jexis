package com.jexis.jexis_backend.card.presentation;

import com.jexis.jexis_backend.auth.application.dto.AuthUser;
import com.jexis.jexis_backend.authorization.application.dto.AuthorizationPageResponseDto;
import com.jexis.jexis_backend.authorization.application.useCases.GetCardAuthorizationsUseCase;
import com.jexis.jexis_backend.authorization.domain.enums.AuthorizationStatus;
import com.jexis.jexis_backend.card.application.dto.CardSpendingLimitUsageDto;
import com.jexis.jexis_backend.card.application.dto.CardPageResponseDto;
import com.jexis.jexis_backend.card.application.dto.CardResponseDto;
import com.jexis.jexis_backend.card.application.useCases.GetAccountCardsUseCase;
import com.jexis.jexis_backend.card.application.useCases.GetCardUseCase;
import com.jexis.jexis_backend.card.application.useCases.GetCardSpendingLimitUsageUseCase;
import com.jexis.jexis_backend.card.domain.enums.CardStatus;
import com.jexis.jexis_backend.common.dtoHelpers.DtoHelper;
import com.jexis.jexis_backend.common.web.error.ErrorResponse;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

@RestController
@RequestMapping("/accounts/{accountId}")
@PreAuthorize("@accountAuthorization.canEdit(authentication.principal.id(), #accountId)")
@RequiredArgsConstructor
public class AccountCardController {
    private final GetAccountCardsUseCase getAccountCards;
    private final GetCardUseCase getCard;
    private final GetCardAuthorizationsUseCase getCardAuthorizations;
    private final GetCardSpendingLimitUsageUseCase getCardSpendingLimitUsage;
    private final DtoHelper dtoHelper;

    @GetMapping("/cards")
    public CardPageResponseDto list(
            @PathVariable UUID accountId,
            @RequestParam(required = false) UUID walletId,
            @RequestParam(required = false) UUID cardholderId,
            @RequestParam(defaultValue = "1") @Min(1) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int pageSize,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) CardStatus status,
            @RequestParam(required = false) String brand,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String sortBy,
            @RequestParam(required = false) String sortDirection) {
        var result = getAccountCards.execute(accountId, walletId, cardholderId, page, pageSize, search, status, brand, type, sortBy,
                sortDirection);
        return new CardPageResponseDto(result.getContent().stream().map(dtoHelper::toCardDto).toList(),
                page, pageSize, result.getTotalElements(), result.getTotalPages());
    }

    @GetMapping("/my-cards")
    @PreAuthorize("@accountAuthorization.canView(authentication.principal.id(), #accountId)")
    public CardPageResponseDto listMine(
            @PathVariable UUID accountId,
            @AuthenticationPrincipal AuthUser user,
            @RequestParam(defaultValue = "1") @Min(1) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int pageSize,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String sortBy,
            @RequestParam(required = false) String sortDirection) {
        var result = getAccountCards.executeForUser(accountId, user.id(), page, pageSize, search,
                sortBy, sortDirection);
        return new CardPageResponseDto(result.getContent().stream().map(dtoHelper::toCardDto).toList(),
                page, pageSize, result.getTotalElements(), result.getTotalPages());
    }

    @GetMapping("/my-cards/{cardId}/spending-limit-usage")
    @PreAuthorize("@accountAuthorization.canView(authentication.principal.id(), #accountId)")
    public List<CardSpendingLimitUsageDto> mySpendingLimitUsage(
            @PathVariable UUID accountId, @PathVariable UUID cardId, @AuthenticationPrincipal AuthUser user) {
        return getCardSpendingLimitUsage.executeForUser(accountId, cardId, user.id());
    }

    @GetMapping("/cards/{cardId}")
    public CardResponseDto find(@PathVariable UUID accountId, @PathVariable UUID cardId) {
        return dtoHelper.toCardDto(getCard.execute(accountId, cardId));
    }

    @GetMapping("/cards/{cardId}/spending-limit-usage")
    public List<CardSpendingLimitUsageDto> spendingLimitUsage(
            @PathVariable UUID accountId, @PathVariable UUID cardId) {
        return getCardSpendingLimitUsage.execute(accountId, cardId);
    }

    @GetMapping("/cards/{cardId}/authorizations")
    public AuthorizationPageResponseDto listAuthorizations(
            @PathVariable UUID accountId,
            @PathVariable UUID cardId,
            @RequestParam(defaultValue = "1") @Min(1) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int pageSize,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) Boolean approved,
            @RequestParam(required = false) AuthorizationStatus status,
            @RequestParam(required = false) String sortBy,
            @RequestParam(required = false) String sortDirection) {
        var result = getCardAuthorizations.execute(accountId, cardId, page, pageSize, search, approved, status,
                sortBy, sortDirection);
        return new AuthorizationPageResponseDto(result.getContent().stream().map(dtoHelper::toAuthorizationDto).toList(),
                page, pageSize, result.getTotalElements(), result.getTotalPages());
    }

    @ExceptionHandler({HandlerMethodValidationException.class, MethodArgumentTypeMismatchException.class,
            IllegalArgumentException.class})
    public ResponseEntity<ErrorResponse> invalidQuery(Exception ex) {
        return ResponseEntity.badRequest().body(
                new ErrorResponse(400, "INVALID_QUERY", "Invalid pagination, filter or sort parameter"));
    }
}
