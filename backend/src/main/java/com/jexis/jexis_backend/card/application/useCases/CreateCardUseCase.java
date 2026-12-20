package com.jexis.jexis_backend.card.application.useCases;

import com.jexis.jexis_backend.audit.application.CardAudit;
import com.jexis.jexis_backend.account.application.useCases.CheckAccountResourceLimitUseCase;
import com.jexis.jexis_backend.account.application.useCases.LockAccountUseCase;
import com.jexis.jexis_backend.account.domain.entities.Account;
import com.jexis.jexis_backend.account.domain.enums.AccountResource;
import com.jexis.jexis_backend.account.domain.exception.ResourceLimitException;
import com.jexis.jexis_backend.card.application.dto.CreateCardDto;
import com.jexis.jexis_backend.card.domain.entities.Card;
import com.jexis.jexis_backend.card.domain.enums.CardStatus;
import com.jexis.jexis_backend.card.domain.exceptions.UserIsNotMemberException;
import com.jexis.jexis_backend.card.infrastructure.CardRepository;
import com.jexis.jexis_backend.cardholder.application.useCases.GetCardHolderUseCase;
import com.jexis.jexis_backend.cardholder.domain.entities.CardHolder;
import com.jexis.jexis_backend.member.application.useCases.CanAccessUseCase;
import com.jexis.jexis_backend.stripe.application.useCases.CreateStripeCardUseCase;
import com.jexis.jexis_backend.user.domain.entities.User;
import com.jexis.jexis_backend.wallet.application.useCases.GetWalletUseCase;
import com.jexis.jexis_backend.wallet.domain.entities.Wallet;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class CreateCardUseCase {
    private final CardRepository cardRepo;
    private final CreateStripeCardUseCase createStripeCard;
    private final GetCardHolderUseCase getCardHolderUseCase;
    private final GetWalletUseCase getWalletUseCase;
    private final CanAccessUseCase canAccessUseCase;
    private final LockAccountUseCase lockAccount;
    private final CheckAccountResourceLimitUseCase checkLimit;
    private final CardAudit audit;

    @Transactional
    public Card execute(CreateCardDto dto) {
        UUID accountId = dto.getAccountId();
        Account account = lockAccount.execute(accountId);
        CardHolder cardHolder = getCardHolderUseCase.execute(dto.getCardHolderId());
        Wallet wallet = getWalletUseCase.execute(dto.getWalletId());

        if (!accountId.equals(cardHolder.getAccount().getId()) || !accountId.equals(wallet.getAccount().getId())) {
            throw new ResourceLimitException(403, "ACCOUNT_RESOURCE_MISMATCH", "Wallet and cardholder must belong to the account");
        }

        User user = cardHolder.getUser();
        if (dto.getUserId() != null && !dto.getUserId().equals(user.getId())) {
            throw new ResourceLimitException(400, "CARDHOLDER_USER_MISMATCH", "The user must match the selected cardholder");
        }
        if (!canAccessUseCase.execute(user.getId(), accountId)) {
            throw new UserIsNotMemberException();
        }
        checkLimit.requireCapacity(accountId, AccountResource.CARDS, 1);

        var stripeCard = createStripeCard.execute(cardHolder.getStripeCardHolderId(),
                wallet.getStripeFinancialAccountId(), account.getConnectAccountId(), wallet.getCurrency());

        Card card = cardRepo.save(new Card(stripeCard.getId(), cardHolder, wallet, user, stripeCard.getLast4(),
                CardStatus.valueOf(stripeCard.getStatus()), stripeCard.getBrand(), stripeCard.getType(),
                stripeCard.getCurrency(), stripeCard.getExpYear()));
        audit.issued(card);
        return card;
    }
}
