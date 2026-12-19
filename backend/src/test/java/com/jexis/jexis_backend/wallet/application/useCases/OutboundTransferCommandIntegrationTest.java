package com.jexis.jexis_backend.wallet.application.useCases;

import static org.junit.jupiter.api.Assertions.*;
import com.jexis.jexis_backend.auth.application.dto.AuthUser;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.jdbc.core.JdbcTemplate;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import com.jexis.jexis_backend.account.domain.entities.Account;
import com.jexis.jexis_backend.account.infrastructure.AccountRepository;
import com.jexis.jexis_backend.user.domain.entities.User;
import com.jexis.jexis_backend.user.domain.enums.UserRole;
import com.jexis.jexis_backend.user.infrastructure.UserRepository;
import com.jexis.jexis_backend.externalAccount.domain.entities.ExternalAccount;
import com.jexis.jexis_backend.wallet.domain.entities.Wallet;
import com.jexis.jexis_backend.wallet.infrastructure.*;
import com.jexis.jexis_backend.wallet.application.dto.CreateOutboundTransferDto;

@ActiveProfiles("test")
@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:transfer_commands;MODE=PostgreSQL;NON_KEYWORDS=KEY,VALUE,INTERVAL;DB_CLOSE_DELAY=-1",
    "management.health.rabbit.enabled=false"})
class OutboundTransferCommandIntegrationTest {
    @Autowired OutboundTransferCommands commands;
    @Autowired JdbcTemplate jdbc;

    private void authenticate(User user) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                new AuthUser(user.getId(), "Transfer", user.getEmail(), true, List.of()), null, List.of()));
    }

    @org.junit.jupiter.api.AfterEach void clear() { SecurityContextHolder.clearContext(); }
    @Autowired OutboundTransferCommandRepository repo;
    @Autowired UserRepository users;
    @Autowired AccountRepository accounts;
    @Autowired WalletRepository wallets;
    @Autowired PlatformTransactionManager transactions;
    @org.springframework.test.context.bean.override.mockito.MockitoBean
    com.jexis.jexis_backend.emailService.infrastructure.messaging.EmailProducer emailProducer;

    @Test void concurrentPreparationCommitsOneIdentityAndSurvivesCallerRollback() throws Exception {
        String unique = UUID.randomUUID().toString();
        User user = users.saveAndFlush(new User("Transfer", "Test", unique + "@example.com", unique,
                "hash", null, List.of(UserRole.USER)));
        Account account = accounts.saveAndFlush(new Account(user.getEmail(), "acct_" + unique, user));
        Wallet wallet = wallets.saveAndFlush(new Wallet("Test", "fa_" + unique, account));
        var destination = new ExternalAccount(account, "pm_1", "Bank", "1234", "US", "usd", true);
        UUID key = UUID.randomUUID();
        var body = new CreateOutboundTransferDto(100L, "usd", null, UUID.randomUUID());
        var executor = Executors.newFixedThreadPool(2);
        var start = new CountDownLatch(1);
        try {
            Callable<UUID> prepare = () -> {
                start.await();
                authenticate(user);
                try {
                    return commands.prepare(wallet, destination, body, key).getId();
                } finally {
                    clear();
                }
            };
            var first = executor.submit(prepare);
            var second = executor.submit(prepare);
            start.countDown();
            UUID id = first.get(10, TimeUnit.SECONDS);
            assertEquals(id, second.get(10, TimeUnit.SECONDS));
            assertEquals(id, repo.findByWalletIdAndRequestKey(wallet.getId(), key).orElseThrow().getId());
        } finally {
            executor.shutdownNow();
        }
        assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM audit_logs WHERE account_id = ? AND action = 'TRANSFER_REQUESTED'",
                Integer.class, account.getId()));
        authenticate(user);
        UUID anotherKey = UUID.randomUUID();
        assertThrows(IllegalStateException.class, () -> new TransactionTemplate(transactions).execute(status -> {
            commands.prepare(wallet, destination, body, anotherKey);
            throw new IllegalStateException("Remote response lost");
        }));
        var stored = repo.findByWalletIdAndRequestKey(wallet.getId(), anotherKey).orElseThrow();
        assertNull(stored.getDescription());
        commands.rejected(wallet, stored.getId());
        commands.rejected(wallet, stored.getId());
        assertEquals(1, jdbc.queryForObject("""
                SELECT count(*) FROM audit_logs WHERE account_id = ? AND action = 'TRANSFER_REJECTED'
                    AND actor_id IS NULL AND actor_type = 'STRIPE' AND resource_id = ?
                """, Integer.class, account.getId(), stored.getId()));
        commands.complete(stored.getId(), "obt_1");
        assertEquals("obt_1", repo.findById(stored.getId()).orElseThrow().getStripeTransferId());
    }
}
