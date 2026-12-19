package com.jexis.jexis_backend.wallet.presentation;

import com.jexis.jexis_backend.wallet.application.useCases.GetDepositDetails;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class WalletDepositController {
    private final GetDepositDetails deposits;

    @GetMapping("/accounts/{accountId}/wallets/{walletId}/deposit-details")
    @PreAuthorize("@walletAuthorization.canAddMoney(authentication.principal.id(), #accountId, #walletId)")
    public ResponseEntity<GetDepositDetails.Details> details(@PathVariable UUID accountId, @PathVariable UUID walletId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(deposits.execute(accountId, walletId));
    }
}
