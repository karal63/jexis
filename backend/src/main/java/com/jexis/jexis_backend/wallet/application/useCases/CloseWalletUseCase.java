package com.jexis.jexis_backend.wallet.application.useCases;

import com.jexis.jexis_backend.audit.application.RecordAuditLogUseCase;
import com.jexis.jexis_backend.stripe.application.useCases.CloseStripeWalletUseCase;
import com.jexis.jexis_backend.wallet.domain.entities.Wallet;
import com.jexis.jexis_backend.account.application.useCases.GetAccountUseCase;
import com.jexis.jexis_backend.wallet.domain.exceptions.WalletNotFoundException;
import java.time.LocalDateTime;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class CloseWalletUseCase {
    private final GetWalletUseCase wallets;
    private final CloseStripeWalletUseCase stripe;
    private final RecordAuditLogUseCase audit;
    private final GetAccountUseCase accounts;

    @Transactional
    public void execute(UUID accountId, UUID walletId) {
        var account = accounts.execute(accountId);
        Wallet wallet = wallets.forUpdate(walletId);
        if (!accountId.equals(wallet.getAccount().getId())) throw new WalletNotFoundException();
        stripe.execute(account.getConnectAccountId(), wallet.getStripeFinancialAccountId());
        audit.walletClosed(wallet);
        wallet.setIsDeleted(true);
        wallet.setDeletedAt(LocalDateTime.now());
    }
}
