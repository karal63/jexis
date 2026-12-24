package com.jexis.jexis_backend.transaction.application.useCases;

import com.jexis.jexis_backend.authorization.application.useCases.GetAuthorizationByStripeIdUseCase;
import com.jexis.jexis_backend.authorization.domain.entities.Authorization;
import com.jexis.jexis_backend.card.application.useCases.GetCardByStripeIdUseCase;
import com.jexis.jexis_backend.card.domain.entities.Card;
import com.jexis.jexis_backend.stripe.application.useCases.GetStripeDebitTransactionUseCase;
import com.jexis.jexis_backend.stripe.application.useCases.GetStripeTransactionUseCase;
import com.jexis.jexis_backend.transaction.application.dto.CreateCardTransactionDto;
import com.jexis.jexis_backend.transaction.domain.entities.Transaction;
import com.jexis.jexis_backend.transaction.infrastructure.TransactionRepository;
import com.jexis.jexis_backend.wallet.application.useCases.GetWalletByFAIdUseCase;
import com.jexis.jexis_backend.wallet.application.useCases.SyncBalanceUseCase;
import com.jexis.jexis_backend.wallet.domain.entities.Wallet;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.Optional;

@Service
@RequiredArgsConstructor
public class CreateCardTransactionUseCase {
    private final GetStripeTransactionUseCase getStripeTransactionUseCase;
    private final GetStripeDebitTransactionUseCase getStripeDebitTransactionUseCase;
    private final GetWalletByFAIdUseCase getWalletByFAIdUseCase;
    private final TransactionRepository repo;
    private final GetCardByStripeIdUseCase  getCardByStripeIdUseCase;
    private final GetAuthorizationByStripeIdUseCase  getAuthorizationByStripeIdUseCase;
    private final SyncBalanceUseCase syncBalanceUseCase;

    public void execute(CreateCardTransactionDto dto) {
        // A redelivery must not overwrite a later update. The unique Stripe object ID
        // also protects against concurrent inserts.
        if (repo.findByStripeObjectId(dto.stripeObjectId()).isPresent()) return;
        var treasuryTransaction = dto.type() == TransactionType.CARD_REFUND
                ? getStripeTransactionUseCase.forReceivedCredit(dto.accountId(), dto.treasuryFlowId())
                : getStripeTransactionUseCase.execute(dto.accountId(), getStripeDebitTransactionUseCase
                        .execute(dto.accountId(), dto.treasuryFlowId()).getTransaction());
        Wallet wallet = getWalletByFAIdUseCase.execute(treasuryTransaction.getFinancialAccount());
        Card card = getCardByStripeIdUseCase.executeForActivity(dto.cardId());
        if (!wallet.getAccount().getConnectAccountId().equals(dto.accountId())
                || !wallet.getStripeFinancialAccountId().equals(card.getTreasuryAccount().getStripeFinancialAccountId())) {
            throw new IllegalStateException("Issuing transaction does not belong to this wallet");
        }

        Optional<Authorization> authorization = Optional.ofNullable(dto.authorizationId())
                .map(getAuthorizationByStripeIdUseCase::execute);
        authorization.ifPresent(auth -> {
            if (!dto.cardId().equals(auth.getCard().getStripeCardId())
                    || !wallet.getStripeFinancialAccountId().equals(auth.getWallet().getStripeFinancialAccountId())) {
                throw new IllegalStateException("Issuing transaction does not match the authorization");
            }
        });
        syncBalanceUseCase.execute(dto.accountId(), treasuryTransaction.getFinancialAccount());

        Transaction transaction = new Transaction(
                wallet,
                treasuryTransaction.getId(),
                dto.stripeObjectId(),
                dto.type(),
                dto.amount(),
                dto.currency(),
                dto.status(),
                dto.direction()
        );

        transaction.setCard(card);
        transaction.setAuthorization(authorization.orElse(null));
        transaction.setStripeCreatedAt(dto.stripeCreatedAt());
        transaction.setMerchantAmount(dto.merchantAmount());
        transaction.setMerchantCurrency(dto.merchantCurrency());
        transaction.setMerchantName(dto.merchantName());
        transaction.setMerchantCategory(dto.merchantCategory());
        transaction.setMerchantCity(dto.merchantCity());
        transaction.setMerchantCountry(dto.merchantCountry());

        repo.save(transaction);
    }
}
