package com.jexis.jexis_backend.externalAccount.presentation;

import com.jexis.jexis_backend.admin.AdminQuery;
import com.jexis.jexis_backend.common.dtoHelpers.DtoHelper;
import com.jexis.jexis_backend.externalAccount.application.dto.ExternalAccountPageResponseDto;
import com.jexis.jexis_backend.externalAccount.application.dto.ExternalAccountPageAdminResponseDto;
import com.jexis.jexis_backend.externalAccount.application.dto.ExternalAccountResponseDto;
import com.jexis.jexis_backend.externalAccount.application.useCases.GetAccountExternalAccountsUseCase;
import com.jexis.jexis_backend.externalAccount.application.useCases.GetCurrentExternalBanksUseCase;
import com.jexis.jexis_backend.externalAccount.application.useCases.GetExternalAccountUseCase;
import com.jexis.jexis_backend.externalAccount.application.useCases.GetExternalAccountsUseCase;
import com.jexis.jexis_backend.externalAccount.domain.entities.ExternalAccount;
import com.stripe.exception.StripeException;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/")
@RequiredArgsConstructor
public class ExternalAccountController {
    private final GetExternalAccountsUseCase getExternalAccountsUseCase;
    private final GetAccountExternalAccountsUseCase getAccountExternalAccountsUseCase;
    private final GetCurrentExternalBanksUseCase getCurrentExternalBanksUseCase;
    private final GetExternalAccountUseCase getExternalAccountUseCase;
    private final DtoHelper dtoHelper;

    @GetMapping("/admin/external-accounts")
    @PreAuthorize("@adminAuthorization.has('EXTERNAL_ACCOUNTS_READ')")
    public ExternalAccountPageAdminResponseDto getAllExternalAccounts(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int pageSize,
            @RequestParam(required = false) UUID accountId,
            @RequestParam(required = false) UUID recordId,
            @RequestHeader(value = "X-Jexis-Search", required = false) String encoded,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) Boolean isDefault,
            @RequestParam(required = false) String sortBy,
            @RequestParam(required = false) String sortDirection) {
        Page<ExternalAccount> externalAccountsPage = getExternalAccountsUseCase.execute(page, pageSize,
                accountId, recordId, AdminQuery.search(encoded, search),
                isDefault, sortBy, sortDirection);
        return mapToPageAdminResponse(externalAccountsPage, page, pageSize);
    }

    @GetMapping("/accounts/{accountId}/external-accounts")
    @PreAuthorize("@externalAccountAuthorization.canViewAccountExternalAccounts(authentication.principal.id(), #accountId)")
    public ExternalAccountPageResponseDto getAccountExternalAccounts(
            @PathVariable UUID accountId,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int pageSize,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) Boolean isDefault,
            @RequestParam(required = false) String sortBy,
            @RequestParam(required = false) String sortDirection) {
        Page<ExternalAccount> externalAccountsPage = getAccountExternalAccountsUseCase.execute(accountId, page,
                pageSize, search, isDefault, sortBy, sortDirection);
        return mapToPageResponse(externalAccountsPage, page, pageSize);
    }

    @GetMapping(value = "/accounts/{accountId}/external-accounts", params = "current=true")
    @PreAuthorize("@externalAccountAuthorization.canViewAccountExternalAccounts(authentication.principal.id(), #accountId)")
    public ResponseEntity<ExternalAccountPageResponseDto> getCurrentExternalBanks(
            @PathVariable UUID accountId) throws StripeException {
        var banks = new PageImpl<>(getCurrentExternalBanksUseCase.execute(accountId));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(mapToPageResponse(banks, 1, banks.getSize()));
    }

    @GetMapping("/external-accounts/{id}")
    @PreAuthorize("@externalAccountAuthorization.canView(authentication.principal.id(), #id)")
    public ExternalAccountResponseDto getExternalAccount(@PathVariable UUID id) {
        ExternalAccount externalAccount = getExternalAccountUseCase.execute(id);
        return dtoHelper.toExternalAccountDto(externalAccount);
    }

    private ExternalAccountPageResponseDto mapToPageResponse(Page<ExternalAccount> externalAccountsPage, int page,
            int pageSize) {
        return new ExternalAccountPageResponseDto(
                externalAccountsPage.getContent().stream()
                        .map(dtoHelper::toExternalAccountDto)
                        .toList(),
                page,
                pageSize,
                externalAccountsPage.getTotalElements(),
                externalAccountsPage.getTotalPages());
    }

    private ExternalAccountPageAdminResponseDto mapToPageAdminResponse(Page<ExternalAccount> externalAccountsPage, int page,
            int pageSize) {
        return new ExternalAccountPageAdminResponseDto(
                externalAccountsPage.getContent().stream()
                        .map(dtoHelper::toExternalAccountAdminDto)
                        .toList(),
                page,
                pageSize,
                externalAccountsPage.getTotalElements(),
                externalAccountsPage.getTotalPages());
    }
}
