package com.jexis.jexis_backend.account.application.useCases;

import com.jexis.jexis_backend.account.application.dto.AccountOverviewResponse.CashFlow;
import com.jexis.jexis_backend.account.application.dto.AccountOverviewResponse.PendingTransfer;
import com.jexis.jexis_backend.account.application.dto.AccountOverviewResponse.PendingTransferGroup;
import com.jexis.jexis_backend.account.application.dto.AccountOverviewResponse.PurchaseDay;
import com.jexis.jexis_backend.account.application.dto.AccountOverviewResponse.TransferIssue;
import com.jexis.jexis_backend.account.application.dto.AccountOverviewResponse.WalletBalance;
import com.jexis.jexis_backend.account.domain.entities.Account;
import com.jexis.jexis_backend.transaction.domain.entities.Transaction;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionDirection;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionStatus;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionType;
import com.jexis.jexis_backend.user.domain.entities.User;
import com.jexis.jexis_backend.wallet.domain.entities.Wallet;
import jakarta.persistence.EntityManager;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import static com.jexis.jexis_backend.transaction.domain.enums.TransactionStatus.*;
import static com.jexis.jexis_backend.transaction.domain.enums.TransactionType.*;
import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class AccountOverviewDatabaseTest {
    private static final LocalDateTime NOW = LocalDateTime.parse("2026-12-10T12:00:00");

    @Autowired EntityManager entities;
    @Autowired GetAccountOverviewUseCase overview;

    @Test
    void totalsCurrentWalletsAndWalletDenominatedPurchasesExactly() {
        var account = account();
        var first = wallet(account, Long.MAX_VALUE, false);
        var second = wallet(account, 20, false);
        var closed = wallet(account, 900, true);
        var outside = wallet(account(), 800, false);
        var firstDay = NOW.toLocalDate().minusDays(29).atStartOfDay();
        transaction(first, CARD_TRANSACTION, COMPLETED, Long.MIN_VALUE, firstDay);
        transaction(second, CARD_TRANSACTION, COMPLETED, -200, firstDay);
        transaction(closed, CARD_TRANSACTION, COMPLETED, -300, NOW);
        transaction(outside, CARD_TRANSACTION, COMPLETED, -17, NOW);
        transaction(first, CARD_TRANSACTION, COMPLETED, -5, firstDay.minusSeconds(1));
        transaction(first, CARD_TRANSACTION, COMPLETED, -7, NOW.toLocalDate().plusDays(1).atStartOfDay());
        transaction(first, CARD_TRANSACTION, PROCESSING, -101, NOW);
        transaction(first, CARD_TRANSACTION, COMPLETED, 107, NOW);
        transaction(first, CARD_AUTHORIZATION, COMPLETED, -102, NOW);
        transaction(first, CARD_REFUND, COMPLETED, 103, NOW);
        transaction(first, CARD_REVERSAL, COMPLETED, 104, NOW);
        transaction(first, INBOUND_TRANSFER, COMPLETED, 105, NOW);
        transaction(first, OUTBOUND_TRANSFER, COMPLETED, -106, NOW);
        transaction(first, OUTBOUND_TRANSFER, CANCELED, -402, NOW);
        transaction(first, OUTBOUND_TRANSFER, FAILED, -403, NOW);
        transaction(first, OUTBOUND_TRANSFER, RETURNED, -404, NOW);

        var response = overview.summarize(account.getId(), NOW);

        assertThat(response.currency()).isEqualTo("USD");
        assertThat(response.walletCount()).isEqualTo(2);
        assertThat(response.availableBalance()).isEqualTo("9223372036854775827");
        assertThat(response.walletBalances()).containsExactly(
                new WalletBalance(first.getId(), first.getName(), Long.toString(Long.MAX_VALUE), "USD"),
                new WalletBalance(second.getId(), second.getName(), "20", "USD"));
        assertThat(response.cashFlow()).isEqualTo(new CashFlow("419", "9223372036854776414", "-9223372036854775995"));
        assertThat(response.cardPurchases().total()).isEqualTo("9223372036854776308");
        var days = response.cardPurchases().days();
        assertThat(days).hasSize(30);
        assertThat(days.get(0)).isEqualTo(new PurchaseDay(firstDay.toLocalDate(), "9223372036854776008"));
        assertThat(days.subList(1, 29)).allMatch(day -> day.amount().equals("0"));
        assertThat(days.get(29)).isEqualTo(new PurchaseDay(NOW.toLocalDate(), "300"));
        assertThat(response.pendingTransfers().outgoing().items()).isEmpty();
    }

    @Test
    void totalsEveryPendingTransferByDirectionAndPreviewsTheNewestThree() {
        var account = account();
        var wallet = wallet(account, 0, false);
        var outside = wallet(account(), 0, false);
        var inbound = transaction(wallet, INBOUND_TRANSFER, PROCESSING, 100, NOW);
        transaction(wallet, OUTBOUND_TRANSFER, PROCESSING, -57, NOW.minusDays(42));
        var third = transaction(wallet, OUTBOUND_TRANSFER, PROCESSING, -34, NOW.minusDays(2));
        var second = transaction(wallet, OUTBOUND_TRANSFER, PROCESSING, -20, NOW.minusDays(1));
        var newest = transaction(wallet, OUTBOUND_TRANSFER, PROCESSING, Long.MIN_VALUE, NOW);
        var expectedArrival = NOW.plusDays(2);
        entities.find(Transaction.class, newest).setExpectedArrivalDate(expectedArrival);
        transaction(wallet, OUTBOUND_TRANSFER, COMPLETED, -77, NOW);
        transaction(wallet, OUTBOUND_TRANSFER, RETURNED, -64, NOW);
        transaction(wallet, CARD_AUTHORIZATION, PROCESSING, -12, NOW);
        transaction(outside, OUTBOUND_TRANSFER, PROCESSING, -81, NOW);

        var pending = overview.summarize(account.getId(), NOW).pendingTransfers();

        assertThat(pending.incoming()).isEqualTo(new PendingTransferGroup(1, "100", List.of(
                new PendingTransfer(inbound, "Test Bank", "1234", "100", "usd", null))));
        assertThat(pending.outgoing().count()).isEqualTo(4);
        assertThat(pending.outgoing().amount()).isEqualTo("9223372036854775919");
        assertThat(pending.outgoing().items()).extracting(PendingTransfer::id).containsExactly(newest, second, third);
        assertThat(pending.outgoing().items().get(0)).isEqualTo(
                new PendingTransfer(newest, "Test Bank", "1234", "9223372036854775808", "usd", expectedArrival.toLocalDate()));
    }

    @Test
    void returnsOnlyThreeNewestCurrentTransferIssuesInTheAccount() {
        var account = account();
        var wallet = wallet(account, 0, false);
        var otherWallet = wallet(account(), 0, false);
        transaction(wallet, OUTBOUND_TRANSFER, FAILED, -11, NOW.minusDays(30).minusSeconds(1));
        transaction(wallet, OUTBOUND_TRANSFER, FAILED, -12, NOW.minusDays(29));
        transaction(wallet, OUTBOUND_TRANSFER, RETURNED, -13, NOW.minusDays(30));
        var older = transaction(wallet, OUTBOUND_TRANSFER, FAILED, -20, NOW.minusDays(2));
        var newer = transaction(wallet, OUTBOUND_TRANSFER, RETURNED, -30, NOW.minusDays(1));
        var newest = transaction(wallet, OUTBOUND_TRANSFER, FAILED, -40, NOW.minusHours(1));
        transaction(wallet, OUTBOUND_TRANSFER, COMPLETED, -50, NOW);
        transaction(wallet, INBOUND_TRANSFER, FAILED, 60, NOW);
        transaction(otherWallet, OUTBOUND_TRANSFER, FAILED, -70, NOW);

        var result = overview.summarize(account.getId(), NOW);
        assertThat(result.transferIssues()).extracting(TransferIssue::id).containsExactly(newest, newer, older);
        assertThat(result.transferIssues().get(0))
                .isEqualTo(new TransferIssue(newest, "Test Bank", "1234", "-40", "usd", FAILED));
    }

    @Test
    void includesAnIssueExactlyAtTheRollingWindowBoundary() {
        var account = account();
        var wallet = wallet(account, 0, false);
        var boundary = NOW.minusDays(30);
        var inside = transaction(wallet, OUTBOUND_TRANSFER, RETURNED, -13, boundary);
        transaction(wallet, OUTBOUND_TRANSFER, FAILED, -11, boundary.minusSeconds(1));
        assertThat(overview.summarize(account.getId(), NOW).transferIssues())
                .extracting(TransferIssue::id).containsExactly(inside);
    }

    @Test
    void returnsZeroBalanceAndThirtyEmptyDaysForANewAccount() {
        var result = overview.summarize(account().getId(), NOW);
        assertThat(result.walletCount()).isZero();
        assertThat(result.availableBalance()).isEqualTo("0");
        assertThat(result.walletBalances()).isEmpty();
        assertThat(result.cashFlow()).isEqualTo(new CashFlow("0", "0", "0"));
        assertThat(result.pendingTransfers().incoming()).isEqualTo(new PendingTransferGroup(0, "0", List.of()));
        assertThat(result.pendingTransfers().outgoing()).isEqualTo(new PendingTransferGroup(0, "0", List.of()));
        assertThat(result.cardPurchases().days()).hasSize(30).allMatch(day -> day.amount().equals("0"));
        assertThat(result.cardPurchases().total()).isEqualTo("0");
        assertThat(result.transferIssues()).isEmpty();
    }

    private Account account() {
        var email = UUID.randomUUID() + "@example.com";
        var user = new User("Test", "Owner", email, null, "password", null, List.of());
        entities.persist(user);
        var account = new Account(email, UUID.randomUUID().toString(), user);
        entities.persist(account);
        return account;
    }

    private Wallet wallet(Account account, long balance, boolean closed) {
        var wallet = new Wallet("Wallet", UUID.randomUUID().toString(), account);
        wallet.setAvailableBalance(balance);
        wallet.setIsDeleted(closed);
        entities.persist(wallet);
        return wallet;
    }

    private UUID transaction(Wallet wallet, TransactionType type, TransactionStatus status, long amount,
                             LocalDateTime createdAt) {
        var row = new Transaction(wallet, null, UUID.randomUUID().toString(), type, amount, "usd", status,
                amount < 0 ? TransactionDirection.DEBIT : TransactionDirection.CREDIT);
        row.setMerchantAmount(1L);
        row.setMerchantCurrency("eur");
        row.setBankName("Test Bank");
        row.setBankAccountLast4("1234");
        row.setCreatedAt(createdAt);
        entities.persist(row);
        return row.getId();
    }
}
