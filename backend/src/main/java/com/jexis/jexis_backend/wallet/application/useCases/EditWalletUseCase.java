package com.jexis.jexis_backend.wallet.application.useCases;

import com.jexis.jexis_backend.audit.application.RecordAuditLogUseCase;
import com.jexis.jexis_backend.stripe.application.useCases.UpdateStripeWalletUseCase;
import com.jexis.jexis_backend.wallet.domain.entities.Wallet;
import com.jexis.jexis_backend.wallet.application.dto.EditWalletDto;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class EditWalletUseCase {
    private final GetWalletUseCase wallets;
    private final UpdateStripeWalletUseCase stripe;
    private final RecordAuditLogUseCase audit;

    @Transactional
    public Wallet execute(UUID id, EditWalletDto dto) {
        Wallet wallet = wallets.forUpdate(id);
        if (dto.getName() != null && !dto.getName().equals(wallet.getName())) {
            stripe.execute(wallet.getAccount().getConnectAccountId(), wallet.getStripeFinancialAccountId(), dto);
            audit.walletRenamed(wallet, dto.getName());
            wallet.setName(dto.getName());
        }
        return wallet;
    }
}
