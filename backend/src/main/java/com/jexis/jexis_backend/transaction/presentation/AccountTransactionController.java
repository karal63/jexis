package com.jexis.jexis_backend.transaction.presentation;

import com.jexis.jexis_backend.auth.application.dto.AuthUser;
import com.jexis.jexis_backend.dispute.application.useCases.CreateDisputeUseCase;
import com.jexis.jexis_backend.authorization.application.dto.AccountAuthorizationResponseDto;
import com.jexis.jexis_backend.authorization.application.dto.PersonalAuthorizationResponseDto;
import com.jexis.jexis_backend.authorization.application.useCases.GetAccountAuthorizationsUseCase;
import com.jexis.jexis_backend.authorization.application.useCases.GetMemberAuthorizationsUseCase;
import com.jexis.jexis_backend.authorization.domain.enums.AuthorizationStatus;
import com.jexis.jexis_backend.common.web.error.ErrorResponse;
import com.jexis.jexis_backend.transaction.application.dto.AccountTransactionResponseDto;
import com.jexis.jexis_backend.transaction.application.useCases.GetTransactionUseCase;
import com.jexis.jexis_backend.transaction.application.useCases.GetTransactionsUseCase;
import com.jexis.jexis_backend.transaction.domain.entities.Transaction;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionDirection;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionStatus;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionType;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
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
@PreAuthorize("@walletAuthorization.canView(authentication.principal.id(), #accountId)")
@RequiredArgsConstructor
public class AccountTransactionController {
    private final GetTransactionsUseCase getTransactions;
    private final GetTransactionUseCase getTransaction;
    private final GetMemberAuthorizationsUseCase getMemberAuthorizations;
    private final GetAccountAuthorizationsUseCase getAccountAuthorizations;
    private final CreateDisputeUseCase disputes;

    public record TransactionPage(List<AccountTransactionResponseDto> items, int page, int pageSize,
                                  long totalItems, int totalPages) {}

    public record PersonalAuthorizationPage(List<PersonalAuthorizationResponseDto> items, int page, int pageSize,
                                            long totalItems, int totalPages) {}

    public record AccountAuthorizationPage(List<AccountAuthorizationResponseDto> items, int page, int pageSize,
                                           long totalItems, int totalPages) {}

    @GetMapping("/transactions")
    public TransactionPage list(
            @PathVariable UUID accountId,
            @RequestParam(required = false) UUID walletId,
            @RequestParam(defaultValue = "1") @Min(1) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int pageSize,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) TransactionType type,
            @RequestParam(required = false) TransactionStatus status,
            @RequestParam(required = false) TransactionDirection direction,
            @RequestParam(required = false) String sortBy,
            @RequestParam(required = false) String sortDirection) {
        var result = getTransactions.executeForAccount(accountId, walletId, page, pageSize, search, type, status,
                direction, sortBy, sortDirection);
        return toPage(result, page, pageSize);
    }

    @GetMapping("/my-transactions")
    @PreAuthorize("@accountAuthorization.canView(authentication.principal.id(), #accountId)")
    public TransactionPage listMine(
            @PathVariable UUID accountId,
            @AuthenticationPrincipal AuthUser user,
            @RequestParam(defaultValue = "1") @Min(1) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int pageSize,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) TransactionType type,
            @RequestParam(required = false) TransactionStatus status,
            @RequestParam(required = false) TransactionDirection direction,
            @RequestParam(required = false) String sortBy,
            @RequestParam(required = false) String sortDirection) {
        var result = getTransactions.executeForUser(accountId, user.id(), page, pageSize, search, type, status,
                direction, sortBy, sortDirection);
        return toPage(result, page, pageSize);
    }

    @GetMapping("/my-transactions/authorizations")
    @PreAuthorize("@accountAuthorization.canView(authentication.principal.id(), #accountId)")
    public PersonalAuthorizationPage listMyAuthorizations(
            @PathVariable UUID accountId,
            @AuthenticationPrincipal AuthUser user,
            @RequestParam(defaultValue = "1") @Min(1) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int pageSize,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) Boolean approved,
            @RequestParam(required = false) AuthorizationStatus status,
            @RequestParam(required = false) String sortBy,
            @RequestParam(required = false) String sortDirection) {
        var result = getMemberAuthorizations.executeForUser(accountId, user.id(), page, pageSize,
                search, approved, status, sortBy, sortDirection);
        return new PersonalAuthorizationPage(result.getContent().stream().map(PersonalAuthorizationResponseDto::from).toList(),
                page, pageSize, result.getTotalElements(), result.getTotalPages());
    }

    @GetMapping("/transactions/authorizations")
    @PreAuthorize("@accountAuthorization.canViewAuthorizations(authentication.principal.id(), #accountId)")
    public AccountAuthorizationPage listAuthorizations(
            @PathVariable UUID accountId,
            @RequestParam(defaultValue = "1") @Min(1) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int pageSize,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) Boolean approved,
            @RequestParam(required = false) AuthorizationStatus status,
            @RequestParam(required = false) String sortBy,
            @RequestParam(required = false) String sortDirection) {
        var result = getAccountAuthorizations.execute(accountId, page, pageSize, search, approved, status,
                sortBy, sortDirection);
        return new AccountAuthorizationPage(result.getContent().stream().map(AccountAuthorizationResponseDto::from).toList(),
                page, pageSize, result.getTotalElements(), result.getTotalPages());
    }

    @GetMapping("/transactions/{transactionId}")
    public AccountTransactionResponseDto find(@PathVariable UUID accountId, @PathVariable UUID transactionId) {
        var transaction = getTransaction.execute(accountId, transactionId);
        return AccountTransactionResponseDto.from(transaction, disputes.summary(transaction));
    }

    @GetMapping("/my-transactions/{transactionId}")
    @PreAuthorize("@disputeAuthorization.canViewPersonalTransaction(authentication.principal.id(), #accountId, #transactionId)")
    public AccountTransactionResponseDto findMine(@PathVariable UUID accountId, @PathVariable UUID transactionId) {
        return find(accountId, transactionId);
    }

    private TransactionPage toPage(Page<Transaction> result, int page, int pageSize) {
        return new TransactionPage(result.getContent().stream().map(AccountTransactionResponseDto::from).toList(),
                page, pageSize, result.getTotalElements(), result.getTotalPages());
    }

    @ExceptionHandler({HandlerMethodValidationException.class, MethodArgumentTypeMismatchException.class,
            IllegalArgumentException.class})
    public ResponseEntity<ErrorResponse> invalidQuery(Exception ex) {
        return ResponseEntity.badRequest().body(
                new ErrorResponse(400, "INVALID_QUERY", "Invalid pagination, filter or sort parameter"));
    }
}
