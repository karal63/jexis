package com.jexis.jexis_backend.authorization.application.useCases;

import com.jexis.jexis_backend.account.domain.entities.Account;
import com.jexis.jexis_backend.authorization.domain.entities.Authorization;
import com.jexis.jexis_backend.authorization.domain.enums.AuthorizationStatus;
import com.jexis.jexis_backend.card.domain.entities.Card;
import com.jexis.jexis_backend.card.domain.enums.CardStatus;
import com.jexis.jexis_backend.cardholder.domain.entities.CardHolder;
import com.jexis.jexis_backend.cardholder.domain.enums.CardHolderStatus;
import com.jexis.jexis_backend.member.domain.entities.Member;
import com.jexis.jexis_backend.member.domain.enums.Role;
import com.jexis.jexis_backend.transaction.domain.entities.Transaction;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionDirection;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionStatus;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionType;
import com.jexis.jexis_backend.user.domain.entities.User;
import com.jexis.jexis_backend.wallet.domain.entities.Wallet;
import jakarta.persistence.EntityManager;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class GetAccountAuthorizationsDatabaseTest {
    @Autowired EntityManager entities;
    @Autowired GetAccountAuthorizationsUseCase authorizations;
    @Autowired GetAuthorizationUseCase records;
    @Autowired tools.jackson.databind.ObjectMapper json;

    @Test
    void includesOnlyMatchingCapturesAndAllowsOnlyTheEligibleCardholderToFreeze() throws Exception {
        var user = new User("Alex", "Taylor", UUID.randomUUID() + "@example.com", null, "password", null, List.of());
        var manager = new User("Sam", "Smith", UUID.randomUUID() + "@example.com", null, "password", null, List.of());
        entities.persist(user);
        entities.persist(manager);
        var wallet = wallet(user);
        entities.persist(new Member(wallet.getAccount(), user, Role.OWNER));
        entities.persist(new Member(wallet.getAccount(), manager, Role.ADMIN));
        var card = card(wallet, wallet.getAccount(), user);
        var hold = authorize(wallet, card, 500, true, "Corner Shop");
        hold.setStatus(AuthorizationStatus.PENDING);
        var first = capture(hold, wallet, card);
        var second = capture(hold, wallet, card);
        capture(hold, wallet, card(wallet, wallet.getAccount(), user));
        capture(hold, wallet(user), card);
        capture(hold, wallet, card).setStatus(TransactionStatus.FAILED);
        capture(hold, wallet, card).setType(TransactionType.CARD_REFUND);
        entities.flush();

        var response = records.details(hold.getId(), user.getId());
        assertThat(response.transactionIds()).containsExactlyInAnyOrder(first.getId(), second.getId());
        assertThat(response.canFreezeCard()).isTrue();
        var body = json.readTree(json.writeValueAsString(response));
        assertThat(body.get("id").asString()).isEqualTo(hold.getId().toString());
        assertThat(body.get("cardId").get("last4").asString()).isEqualTo("4242");
        assertThat(body.get("transactionIds").size()).isEqualTo(2);
        assertThat(records.details(hold.getId(), manager.getId()).canFreezeCard()).isFalse();
        card.setStatus(CardStatus.inactive);
        assertThat(records.details(hold.getId(), user.getId()).canFreezeCard()).isFalse();
        var declined = authorize(wallet, card, 500, false, "Bookshop");
        declined.setDeclineReason("insufficient_funds");
        var rejection = records.details(declined.getId(), user.getId());
        assertThat(rejection.declineReason()).isEqualTo("insufficient_funds");
        assertThat(rejection.transactionIds()).isEmpty();
    }

    private Transaction capture(Authorization authorization, Wallet wallet, Card card) {
        var transaction = new Transaction(wallet, null, UUID.randomUUID().toString(), TransactionType.CARD_TRANSACTION,
                -100L, "usd", TransactionStatus.COMPLETED, TransactionDirection.DEBIT);
        transaction.setAuthorization(authorization);
        transaction.setCard(card);
        entities.persist(transaction);
        return transaction;
    }

    @Test
    void filtersAndPaginatesAcrossAccountCardsWithoutLeakingOtherAccounts() {
        var user = new User("Alex", "Taylor", UUID.randomUUID() + "@example.com", null, "password", null, List.of());
        entities.persist(user);
        var inside = wallet(user);
        var outside = wallet(user);
        var firstCard = card(inside, inside.getAccount(), user);
        var secondCard = card(inside, inside.getAccount(), user);
        secondCard.setIsDeleted(true);
        var outsideCard = card(outside, outside.getAccount(), user);
        var mixedCardholder = card(inside, outside.getAccount(), user);
        var first = authorize(inside, firstCard, 100, false, "Corner Shop");
        var second = authorize(inside, secondCard, 200, false, "Corner Shop");
        authorize(inside, firstCard, 300, true, "Corner Shop");
        authorize(inside, firstCard, 400, false, "Stationery");
        authorize(outside, outsideCard, 500, false, "Corner Shop");
        authorize(inside, outsideCard, 600, false, "Corner Shop");
        authorize(inside, mixedCardholder, 700, false, "Corner Shop");

        var result = authorizations.execute(inside.getAccount().getId(), 2, 1, "  SHOP  ", false,
                AuthorizationStatus.CLOSED, "amount", "desc");
        assertThat(result.getTotalElements()).isEqualTo(2);
        assertThat(result.getContent()).extracting(Authorization::getId).containsExactly(first.getId());

        var byCard = authorizations.execute(inside.getAccount().getId(), 1, 10, "4242", null, null, null, null);
        assertThat(byCard.getContent()).extracting(Authorization::getId).contains(first.getId(), second.getId());
        assertThat(byCard.getTotalElements()).isEqualTo(4);
    }

    private Wallet wallet(User user) {
        var account = new Account("Account", UUID.randomUUID().toString(), user);
        entities.persist(account);
        var wallet = new Wallet("Wallet", UUID.randomUUID().toString(), account);
        entities.persist(wallet);
        return wallet;
    }

    private Card card(Wallet wallet, Account holderAccount, User user) {
        var holder = new CardHolder(UUID.randomUUID().toString(), holderAccount, user, "Alex Taylor",
                "Main Street", "New York", "NY", "US", "10001", CardHolderStatus.active);
        entities.persist(holder);
        var card = new Card(UUID.randomUUID().toString(), holder, wallet, user, "4242", CardStatus.active,
                "visa", "virtual", "usd", 2030L);
        entities.persist(card);
        return card;
    }

    private Authorization authorize(Wallet wallet, Card card, long amount, boolean approved, String merchant) {
        var authorization = new Authorization(UUID.randomUUID().toString(), wallet, card, approved, amount,
                "usd", AuthorizationStatus.CLOSED);
        authorization.setMerchantName(merchant);
        entities.persist(authorization);
        return authorization;
    }
}
