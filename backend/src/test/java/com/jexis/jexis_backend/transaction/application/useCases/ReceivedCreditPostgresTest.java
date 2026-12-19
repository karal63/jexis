package com.jexis.jexis_backend.transaction.application.useCases;

import com.jexis.jexis_backend.stripe.application.useCases.RetrieveFinancialAccountUseCase;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionDirection;
import com.jexis.jexis_backend.transaction.domain.enums.TransactionType;
import com.jexis.jexis_backend.wallet.infrastructure.WalletRepository;
import com.stripe.model.treasury.FinancialAccount;
import com.stripe.model.treasury.ReceivedCredit;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.*;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

@Tag("postgres")
@ActiveProfiles("test")
@DirtiesContext
@SpringBootTest(properties = {
        "spring.datasource.driver-class-name=org.postgresql.Driver",
        "spring.flyway.enabled=true",
        "spring.jpa.hibernate.ddl-auto=validate"
})
class ReceivedCreditPostgresTest {
    private static final String SCHEMA = "funding_test_" + UUID.randomUUID().toString().replace("-", "");

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> System.getenv("TEST_DATABASE_URL"));
        registry.add("spring.datasource.username", () -> System.getenv().getOrDefault("TEST_DATABASE_USERNAME", "postgres"));
        registry.add("spring.datasource.password", () -> System.getenv().getOrDefault("TEST_DATABASE_PASSWORD", ""));
        registry.add("spring.datasource.hikari.schema", () -> SCHEMA);
        registry.add("spring.flyway.schemas", () -> SCHEMA);
    }

    @AfterAll
    static void cleanup(@Autowired JdbcTemplate jdbc) {
        jdbc.execute("DROP SCHEMA " + SCHEMA + " CASCADE");
    }

    @Autowired JdbcTemplate jdbc;
    @Autowired SynchronizeReceivedCredit credits;
    @Autowired GetTransactionsUseCase history;
    @Autowired WalletRepository wallets;
    @MockitoBean RetrieveFinancialAccountUseCase stripe;

    @Test
    void retriesAfterRollbackAndSerializesConcurrentDeliveries() throws Exception {
        assertThat(jdbc.queryForObject("SELECT current_schema()", String.class)).isEqualTo(SCHEMA);
        UUID owner = UUID.randomUUID(), account = UUID.randomUUID(), wallet = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO users (id, first_name, last_name, email, password, is_activated, is_deleted, created_at, public_id)
                VALUES (?, 'Test', 'Owner', 'funding@example.com', 'hashed', true, false, now(), 'funding-test')
                """, owner);
        jdbc.update("""
                INSERT INTO accounts (id, owner_id, connect_account_id, is_deleted, created_at)
                VALUES (?, ?, 'acct_test', false, now())
                """, account, owner);
        jdbc.update("""
                INSERT INTO wallets (id, account_id, name, stripe_financial_account_id, currency, available_balance, is_deleted, created_at)
                VALUES (?, ?, 'Operations', 'fa_test', 'USD', 0, false, now())
                """, wallet, account);
        assertThat(wallets.findFundingWallets(PageRequest.of(0, 100)).getContent()).singleElement()
                .satisfies(source -> {
                    assertThat(source.getFinancialId()).isEqualTo("fa_test");
                    assertThat(source.getConnectId()).isEqualTo("acct_test");
                });
        var credit = new ReceivedCredit();
        credit.setId("rc_test");
        credit.setFinancialAccount("fa_test");
        credit.setNetwork("ach");
        credit.setAmount(1000L);
        credit.setCurrency("usd");
        credit.setStatus("succeeded");
        credit.setTransaction("trxn_test");
        var financial = new FinancialAccount();
        financial.setId("fa_test");
        var balance = new FinancialAccount.Balance();
        balance.setCash(Map.of("usd", 9123L));
        financial.setBalance(balance);
        when(stripe.execute("acct_test", "fa_test")).thenThrow(new IllegalStateException("Temporary failure"))
                .thenReturn(financial);
        assertThatThrownBy(() -> credits.synchronize("acct_test", credit)).hasMessage("Temporary failure");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM transactions", Long.class)).isZero();

        var pool = Executors.newFixedThreadPool(2);
        try {
            var start = new CyclicBarrier(2);
            Callable<Void> deliver = () -> {
                start.await(5, TimeUnit.SECONDS);
                credits.synchronize("acct_test", credit);
                return null;
            };
            var first = pool.submit(deliver);
            var second = pool.submit(deliver);
            first.get(10, TimeUnit.SECONDS);
            second.get(10, TimeUnit.SECONDS);
        } finally {
            pool.shutdownNow();
        }
        verify(stripe, times(2)).execute("acct_test", "fa_test");
        assertThat(jdbc.queryForObject("SELECT available_balance FROM wallets WHERE id = ?", Long.class, wallet))
                .isEqualTo(9123L);
        var page = history.executeForAccount(account, wallet, 1, 20, null, TransactionType.INBOUND_TRANSFER,
                null, TransactionDirection.CREDIT, "createdAt", "desc");
        assertThat(page.getContent()).singleElement().satisfies(t -> assertThat(t.getAmount()).isEqualTo(1000L));
    }
}
