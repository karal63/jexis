package com.jexis.jexis_backend.card.application.useCases;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.jexis.jexis_backend.account.domain.entities.Account;
import com.jexis.jexis_backend.authorization.domain.entities.Authorization;
import com.jexis.jexis_backend.authorization.domain.enums.AuthorizationStatus;
import com.jexis.jexis_backend.card.application.dto.CardSpendingLimitUsageDto;
import com.jexis.jexis_backend.card.domain.entities.Card;
import com.jexis.jexis_backend.card.domain.enums.CardStatus;
import com.jexis.jexis_backend.card.domain.exceptions.CardNotFoundException;
import com.jexis.jexis_backend.cardholder.domain.entities.CardHolder;
import com.jexis.jexis_backend.cardholder.domain.enums.CardHolderStatus;
import com.jexis.jexis_backend.common.dto.SpendingLimit;
import com.jexis.jexis_backend.transaction.domain.entities.Transaction;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionDirection;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionStatus;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionType;
import com.jexis.jexis_backend.user.domain.entities.User;
import com.jexis.jexis_backend.wallet.domain.entities.Wallet;
import jakarta.persistence.EntityManager;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import static com.jexis.jexis_backend.card.domain.enums.SpendingInterval.*;
import static org.assertj.core.api.Assertions.*;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class CardSpendingLimitUsageDatabaseTest {
    private static final LocalDateTime NOW = LocalDateTime.parse("2026-06-01T04:30:00");

    @Autowired EntityManager entities;
    @Autowired GetCardSpendingLimitUsageUseCase usage;

    @Test
    void reportsRemainingHoldsAndCapturesAcrossReplacementsAndUtcWindows() throws Exception {
        var user = new User("Test", "Owner", UUID.randomUUID() + "@example.com", null, "password", null, List.of());
        entities.persist(user);
        var account = new Account("Test", UUID.randomUUID().toString(), user);
        entities.persist(account);
        var wallet = new Wallet("Wallet", UUID.randomUUID().toString(), account);
        entities.persist(wallet);
        var holder = new CardHolder(UUID.randomUUID().toString(), account, user, "Test Owner",
                "Main Street", "New York", "NY", "US", "10001", CardHolderStatus.active);
        entities.persist(holder);
        var original = card(holder, wallet, user);
        var predecessor = card(holder, wallet, user);
        var replacement = card(holder, wallet, user);
        var otherCard = card(holder, wallet, user);
        original.setReplacementCard(predecessor);
        predecessor.setReplacementCard(replacement);
        predecessor.setIsDeleted(true);
        replacement.setSpendingLimits(List.of(new ObjectMapper().readValue("""
                [{"amount":2500,"interval":"per_authorization"},{"amount":10000,"interval":"daily"},
                 {"amount":20000,"interval":"weekly"},{"amount":50000,"interval":"monthly"},
                 {"amount":100000,"interval":"yearly"},{"amount":500000,"interval":"all_time"}]
                """, SpendingLimit[].class)));

        var hold = authorize(predecessor, 8000, true, AuthorizationStatus.PENDING);
        purchase(predecessor, hold, -3500, "USD", NOW.minusMinutes(15));
        purchase(predecessor, hold, -1500, "usd", NOW.minusMinutes(5));
        purchase(replacement, null, -2000, "usd", NOW.toLocalDate().atStartOfDay());
        var legacy = purchase(predecessor, null, -900, "usd", null);
        legacy.setCreatedAt(NOW.toLocalDate().atStartOfDay().minusSeconds(1));
        purchase(original, null, -500, "usd", LocalDateTime.parse("2026-01-01T00:00:00"));
        purchase(original, null, -400, "usd", LocalDateTime.parse("2025-12-31T23:59:59"));
        purchase(replacement, null, -10000, "usd", NOW.plusMinutes(1));
        purchase(replacement, null, -10000, "eur", NOW);
        purchase(otherCard, null, -10000, "usd", NOW);
        authorize(replacement, 9900, false, AuthorizationStatus.PENDING);
        authorize(replacement, 9800, true, AuthorizationStatus.REVERSED);
        authorize(replacement, 9700, true, AuthorizationStatus.CLOSED);
        var duplicate = new Authorization(hold.getStripeAuthorizationId(), wallet, predecessor, true,
                8000L, "usd", AuthorizationStatus.PENDING);
        duplicate.setStripeCreatedAt(hold.getStripeCreatedAt());
        entities.persist(duplicate);
        entities.flush();
        duplicate.setCreatedAt(hold.getCreatedAt().plusMinutes(1));
        entities.flush();
        entities.clear();

        assertThat(usage.calculate(account.getId(), replacement.getId(), NOW)).containsExactly(
                new CardSpendingLimitUsageDto(per_authorization, 2500, null, null, null),
                new CardSpendingLimitUsageDto(daily, 10000, 7000L, 3000L, Instant.parse("2026-06-02T00:00:00Z")),
                new CardSpendingLimitUsageDto(weekly, 20000, 7900L, 3000L, Instant.parse("2026-06-07T00:00:00Z")),
                new CardSpendingLimitUsageDto(monthly, 50000, 7000L, 3000L, Instant.parse("2026-07-01T00:00:00Z")),
                new CardSpendingLimitUsageDto(yearly, 100000, 8400L, 3000L, Instant.parse("2027-01-01T00:00:00Z")),
                new CardSpendingLimitUsageDto(all_time, 500000, 8800L, 3000L, null));
        assertThat(usage.calculate(account.getId(), otherCard.getId(), NOW)).isEmpty();
        assertThat(usage.executeForUser(account.getId(), replacement.getId(), user.getId())).hasSize(6);
        assertThatThrownBy(() -> usage.executeForUser(account.getId(), replacement.getId(), UUID.randomUUID()))
                .isInstanceOf(CardNotFoundException.class);
        assertThatThrownBy(() -> usage.executeForUser(UUID.randomUUID(), replacement.getId(), user.getId()))
                .isInstanceOf(CardNotFoundException.class);
        assertThatThrownBy(() -> usage.executeForUser(account.getId(), predecessor.getId(), user.getId()))
                .isInstanceOf(CardNotFoundException.class);
        assertThatThrownBy(() -> usage.calculate(UUID.randomUUID(), replacement.getId(), NOW))
                .isInstanceOf(CardNotFoundException.class);
    }

    private Card card(CardHolder holder, Wallet wallet, User user) {
        var card = new Card(UUID.randomUUID().toString(), holder, wallet, user, "4242", CardStatus.active,
                "visa", "virtual", "usd", 2030L);
        entities.persist(card);
        return card;
    }

    private Authorization authorize(Card card, long amount, boolean approved, AuthorizationStatus status) {
        var authorization = new Authorization(UUID.randomUUID().toString(), card.getTreasuryAccount(),
                card, approved, amount, "usd", status);
        authorization.setStripeCreatedAt(NOW.minusHours(1));
        entities.persist(authorization);
        return authorization;
    }

    private Transaction purchase(Card card, Authorization hold, long amount, String currency, LocalDateTime occurredAt) {
        var purchase = new Transaction(card.getTreasuryAccount(), null, UUID.randomUUID().toString(),
                TransactionType.CARD_TRANSACTION, amount, currency, TransactionStatus.COMPLETED, TransactionDirection.DEBIT);
        purchase.setCard(card);
        purchase.setAuthorization(hold);
        purchase.setStripeCreatedAt(occurredAt);
        entities.persist(purchase);
        return purchase;
    }
}
