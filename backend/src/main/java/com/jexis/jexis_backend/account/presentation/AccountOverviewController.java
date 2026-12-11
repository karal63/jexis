package com.jexis.jexis_backend.account.presentation;

import com.jexis.jexis_backend.account.application.dto.AccountOverviewResponse;
import com.jexis.jexis_backend.account.application.useCases.GetAccountOverviewUseCase;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class AccountOverviewController {
    private final GetAccountOverviewUseCase getAccountOverview;

    @GetMapping("/accounts/{accountId}/overview")
    @PreAuthorize("@walletAuthorization.canView(authentication.principal.id(), #accountId)")
    public AccountOverviewResponse overview(@PathVariable UUID accountId) {
        return getAccountOverview.execute(accountId);
    }
}
