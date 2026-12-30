package com.jexis.jexis_backend.config;

import com.jexis.jexis_backend.admin.AdminAnalyticsController;
import com.jexis.jexis_backend.admin.AdminQuery;
import com.jexis.jexis_backend.admin.AdminOperationsController;
import com.jexis.jexis_backend.operations.JobMonitor;
import com.jexis.jexis_backend.operations.StripeWebhooks;
import com.jexis.jexis_backend.invitation.application.InvitationExpiry;
import com.jexis.jexis_backend.emailService.infrastructure.messaging.RabbitMQConfig;
import org.springframework.amqp.core.AmqpAdmin;
import org.springframework.amqp.core.QueueInformation;
import org.springframework.aop.aspectj.annotation.AspectJProxyFactory;
import com.jexis.jexis_backend.admin.FinancialInvestigation;
import org.springframework.jdbc.core.simple.JdbcClient;
import java.util.Map;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.*;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.orm.jpa.LocalContainerEntityManagerFactoryBean;
import org.springframework.orm.jpa.vendor.HibernateJpaVendorAdapter;
import static org.assertj.core.api.Assertions.*;

/** Every test owns a random schema; no existing tables or schemas are modified. */
@Tag("postgres")
class MigrationIntegrationTest {
    private static final int LATEST = 36;
    private DriverManagerDataSource dataSource;
    private JdbcTemplate jdbc;
    private String schema;
    private Flyway flyway;

    @BeforeEach
    void setup() {
        schema = "migration_test_" + UUID.randomUUID().toString().replace("-", "");
        dataSource = new DriverManagerDataSource(System.getenv("TEST_DATABASE_URL"),
                System.getenv().getOrDefault("TEST_DATABASE_USERNAME", "postgres"),
                System.getenv().getOrDefault("TEST_DATABASE_PASSWORD", ""));
        jdbc = new JdbcTemplate(dataSource);
        jdbc.execute("CREATE SCHEMA " + schema);
        var properties = new java.util.Properties();
        properties.setProperty("currentSchema", schema);
        dataSource.setConnectionProperties(properties);
        flyway = Flyway.configure().dataSource(dataSource).schemas(schema)
                .baselineOnMigrate(false).cleanDisabled(true).load();
    }

    @AfterEach
    void cleanup() {
        if (jdbc != null && schema != null) jdbc.execute("DROP SCHEMA " + schema + " CASCADE");
    }

    private void validateEntities() {
        var factory = new LocalContainerEntityManagerFactoryBean();
        factory.setDataSource(dataSource);
        factory.setPackagesToScan("com.jexis.jexis_backend");
        factory.setJpaVendorAdapter(new HibernateJpaVendorAdapter());
        factory.setJpaPropertyMap(Map.of(
                "hibernate.hbm2ddl.auto", "validate",
                "hibernate.physical_naming_strategy", "org.hibernate.boot.model.naming.CamelCaseToUnderscoresNamingStrategy",
                "hibernate.implicit_naming_strategy", "org.springframework.boot.hibernate.SpringImplicitNamingStrategy"));
        try { factory.afterPropertiesSet(); }
        finally { factory.destroy(); }
    }

    private UUID insertUserAndAccount(boolean legacySchema) {
        UUID userId = UUID.randomUUID();
        if (legacySchema) {
            jdbc.update("INSERT INTO users (id, first_name, last_name, email, phone_number, password, is_activated, is_deleted, created_at) VALUES (?, 'Test', 'User', 'test@example.com', '+48512345678', 'hashed', false, false, now())", userId);
        } else {
            jdbc.update("INSERT INTO users (id, first_name, last_name, email, phone_number, password, is_activated, is_deleted, created_at, public_id) VALUES (?, 'Test', 'User', 'test@example.com', '+48512345678', 'hashed', false, false, now(), 'test-user-' || nextval('user_public_id_seq'))", userId);
        }
        String insertAccount = legacySchema
                ? "INSERT INTO accounts (id, owner_id, account_link, connect_account_id, is_deleted, created_at) VALUES (?, ?, 'link', 'acct_test', false, now())"
                : "INSERT INTO accounts (id, owner_id, connect_account_id, is_deleted, created_at) VALUES (?, ?, 'acct_test', false, now())";
        jdbc.update(insertAccount, UUID.randomUUID(), userId);
        return userId;
    }

    @Test
    void catalogMigrationPublishesOnlyExistingResourceLimits() {
        Flyway.configure().dataSource(dataSource).schemas(schema).target("35").load().migrate();
        for (String key : java.util.List.of("max_members", "internal_flag", "max_wallets", "max_cards")) {
            jdbc.update("INSERT INTO entitlements (id, created_at, key, type) VALUES (?, now(), ?, 'limit')",
                    UUID.randomUUID(), key);
        }
        flyway.migrate();
        assertThat(jdbc.queryForList("SELECT key FROM entitlements WHERE show_in_catalog ORDER BY display_order",
                String.class)).containsExactly("max_cards", "max_members", "max_wallets");
    }

    @Test
    void staffMigrationPreservesGrantsAndProtectsHistory() {
        Flyway.configure().dataSource(dataSource).schemas(schema).target("33").load().migrate();
        insertUserAndAccount(false);
        jdbc.update("INSERT INTO user_roles SELECT id, 'ADMIN' FROM users");
        jdbc.update("INSERT INTO user_roles SELECT id, 'ADMIN' FROM users");
        flyway.migrate();
        assertThat(jdbc.queryForList("SELECT role FROM user_roles", String.class)).containsExactly("ADMIN");
        jdbc.update("INSERT INTO user_roles SELECT id, 'SUPPORT' FROM users");
        assertThatThrownBy(() -> jdbc.update("INSERT INTO user_roles SELECT id, 'SUPPORT' FROM users"))
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("DELETE FROM admin_staff_changes"))
                .isInstanceOf(org.springframework.dao.DataAccessException.class);
    }

    @Test
    void reportsRedactedFailuresRecoveryAndBrokerHealth() {
        flyway.migrate();
        var db = JdbcClient.create(dataSource);
        var rabbit = org.mockito.Mockito.mock(AmqpAdmin.class);
        var operations = new AdminOperationsController(db, java.util.Optional.of(rabbit));
        assertThat(operations.overview().alerts()).containsExactly("BROKER");
        org.mockito.Mockito.when(rabbit.getQueueInfo(RabbitMQConfig.QUEUE))
                .thenReturn(new QueueInformation(RabbitMQConfig.QUEUE, 99, 1));
        org.mockito.Mockito.when(rabbit.getQueueInfo(RabbitMQConfig.DEAD_QUEUE))
                .thenReturn(new QueueInformation(RabbitMQConfig.DEAD_QUEUE, 2, 0));
        jdbc.update("""
                INSERT INTO email_outbox(id,recipient,subject,body,created_at,next_attempt_at,attempts)
                VALUES (gen_random_uuid(),'private','private','private',now(),now(),2)
                """);

        var event = new com.stripe.model.Event();
        event.setId("evt_test");
        event.setType("invoice.paid");
        var failure = new IllegalStateException("private");
        new StripeWebhooks(db).failed(event, failure);
        assertThat(operations.webhookFailures(1, 10).items()).singleElement().satisfies(item -> {
            assertThat(item.id()).isEqualTo("1");
            assertThat(item.eventId()).isEqualTo("evt_test");
            assertThat(item.eventType()).isEqualTo("invoice.paid");
            assertThat(item.failedAt()).isNotNull();
            assertThat(item.reason()).isEqualTo("IllegalStateException");
        });
        var invites = org.mockito.Mockito.mock(com.jexis.jexis_backend.invitation.infrastructure.InvitationRepository.class);
        org.mockito.Mockito.when(invites.due(org.mockito.Mockito.any(), org.mockito.Mockito.any()))
                .thenThrow(failure).thenReturn(java.util.List.of());
        var proxy = new AspectJProxyFactory(new InvitationExpiry(invites, null));
        proxy.addAspect(new JobMonitor(db));
        InvitationExpiry job = proxy.getProxy();
        assertThatThrownBy(job::expireDue).isSameAs(failure);
        var overview = operations.overview();
        assertThat(overview.alerts()).containsExactlyInAnyOrder("JOB", "WEBHOOK", "BACKLOG", "DELIVERY");
        assertThat(overview.outbox().retrying()).isOne();
        assertThat(overview.toString()).doesNotContain("private");
        assertThat(overview.jobs()).anyMatch(j -> j.status().equals("FAILED") && j.failures() == 1);
        job.expireDue();
        assertThat(operations.overview().jobs()).anyMatch(j -> j.status().equals("SUCCESS")
                && j.failures() == 1 && j.lastFailureAt() != null && j.finishedAt() != null);
        jdbc.update("UPDATE job_monitor SET status='RUNNING', started_at=now()-interval '16 minutes', finished_at=null");
        assertThat(operations.overview().alerts()).contains("LONG_RUNNING");
    }

    @Test
    void comparesUtcPaymentsAndHistoricalSubscriptionSnapshots() {
        flyway.migrate();
        var analytics = new AdminAnalyticsController(JdbcClient.create(dataSource));
        var day = java.time.LocalDate.of(2025, 5, 2);
        assertThatThrownBy(() -> analytics.overview(day, day.minusDays(1))).isInstanceOf(AdminQuery.InvalidQuery.class);
        assertThatThrownBy(() -> analytics.overview(day.minusDays(366), day)).isInstanceOf(AdminQuery.InvalidQuery.class);
        assertThat(analytics.overview(day, day).current().subscriptions().active()).isZero();
        UUID owner = insertUserAndAccount(false);
        jdbc.update("UPDATE accounts SET created_at='2025-05-01'");
        jdbc.update("""
                INSERT INTO prices(id, plan_id, unit_amount, currency, interval, interval_count, active, created_at)
                SELECT gen_random_uuid(), id, 24000, 'eur', 'year', 2, true, now() FROM plans WHERE code='enterprise'
                """);
        jdbc.update("""
                INSERT INTO subscriptions(id,user_id,account_id,plan_id,price_id,status,cancel_at_period_end,
                    current_period_start,created_at,stripe_subscription_id)
                SELECT gen_random_uuid(),?,a.id,p.plan_id,p.id,'ACTIVE',false,now(),'2025-05-01','sub_test'
                FROM accounts a CROSS JOIN prices p WHERE p.currency='eur'
                """, owner);
        jdbc.update("""
                INSERT INTO audit_logs(id,account_id,actor_name,actor_type,action,resource_type,resource_id,
                                            resource_name,changes,created_at)
                SELECT gen_random_uuid(),s.account_id,'Stripe','STRIPE','SUBSCRIPTION_CHANGED','SUBSCRIPTION',s.id,
                    'Plan',jsonb_build_object('status',jsonb_build_object('before','PAST_DUE'),
                        'priceId',jsonb_build_object('before',p.default_price_id)),'2025-05-02 00:00Z'
                FROM subscriptions s CROSS JOIN plans p WHERE p.code='free'
                """);
        jdbc.update("""
                INSERT INTO invoices(id,subscription_id,amount_paid,currency,status,stripe_invoice_id,created_at,
                                     first_payment_failure,paid_at)
                SELECT gen_random_uuid(),id,24000,'eur','PAID','in_test','2025-05-01','2025-05-01 23:59Z','2025-05-02 00:00Z'
                FROM subscriptions
                """);
        var report = analytics.overview(day, day);
        assertThat(report.previous().counts().newCompanies()).isOne();
        assertThat(report.previous().counts().failedPayments()).isOne();
        assertThat(report.previous().subscriptions().pastDue()).isOne();
        assertThat(report.previous().revenue()).isEmpty();
        assertThat(report.previous().mrr()).isEmpty();
        assertThat(report.current().counts().activeCompanies()).isOne();
        assertThat(report.current().counts().newCompanies()).isZero();
        assertThat(report.current().subscriptions().payingCustomers()).isOne();
        assertThat(report.current().plans()).containsEntry("Enterprise (enterprise)", 1L);
        assertThat(report.current().mrr().get("EUR")).isEqualByComparingTo("1000");
        assertThat(report.current().revenue().get("EUR")).isEqualByComparingTo("24000");
        // Later plan changes must restore the previous price even if status did not change.
        jdbc.update("""
                INSERT INTO audit_logs(id,account_id,actor_name,actor_type,action,resource_type,resource_id,
                                            resource_name,changes,created_at)
                SELECT gen_random_uuid(),s.account_id,'Stripe','STRIPE','SUBSCRIPTION_CHANGED','SUBSCRIPTION',s.id,
                    'Plan',jsonb_build_object('priceId',jsonb_build_object('before',s.price_id)),'2025-05-03 00:00Z'
                FROM subscriptions s
                """);
        jdbc.update("UPDATE subscriptions SET price_id=p.default_price_id, plan_id=p.id FROM plans p WHERE p.code='free'");
        var changed = analytics.overview(day.plusDays(1), day.plusDays(1));
        assertThat(changed.previous().mrr()).isEqualTo(report.current().mrr());
        assertThat(changed.current().subscriptions().payingCustomers()).isZero();
        assertThat(changed.current().plans()).containsEntry("Free (free)", 1L);
        var trend = analytics.overview(day.minusDays(2), day.plusDays(1));
        assertThat(trend.granularity()).isEqualTo(AdminAnalyticsController.Granularity.DAY);
        var points = trend.current().series();
        assertThat(points).extracting(p -> p.activeCompanies()).containsExactly(0L, 1L, 1L, 1L);
        assertThat(points).extracting(p -> p.subscriptions().payingCustomers()).containsExactly(0L, 0L, 1L, 0L);
        assertThat(points.get(1).subscriptions().pastDue()).isOne();
        assertThat(points.get(1).revenue()).isEmpty();
        assertThat(points.get(2).revenue().get("EUR")).isEqualByComparingTo("24000");
        assertThat(points.get(2).mrr().get("EUR")).isEqualByComparingTo("1000");
        assertThat(points.get(3).mrr()).isEqualTo(trend.current().mrr());
        assertThat(points.get(3).subscriptions()).isEqualTo(trend.current().subscriptions());
    }

    @Test
    void alignsPartialWeeksAndLeapYearMonthsAndIncludesEmptyBuckets() {
        flyway.migrate();
        var analytics = new AdminAnalyticsController(JdbcClient.create(dataSource));
        var start = java.time.LocalDate.of(2024, 1, 31);
        var week = analytics.overview(start, start.plusDays(31));
        assertThat(week.granularity()).isEqualTo(AdminAnalyticsController.Granularity.WEEK);
        assertThat(week.current().series()).hasSize(5);
        assertThat(week.current().series().get(4).from()).isEqualTo(start.plusDays(28));
        assertThat(week.previous().series().get(4).from()).isEqualTo(start.minusDays(4));
        var year = analytics.overview(start, start.plusDays(365));
        assertThat(year.granularity()).isEqualTo(AdminAnalyticsController.Granularity.MONTH);
        assertThat(year.current().series()).hasSize(12);
        assertThat(year.current().series().get(1).from()).isEqualTo(java.time.LocalDate.of(2024, 2, 29));
        for (int i = 0; i < 12; i++) {
            var now = year.current().series().get(i);
            var prior = year.previous().series().get(i);
            assertThat(prior.from()).isEqualTo(now.from().minusDays(366));
            assertThat(prior.to()).isEqualTo(now.to().minusDays(366));
            assertThat(now.transactions()).isZero();
            assertThat(now.subscriptions().active()).isZero();
        }
    }

    @Test
    void tracesCardActivityAndPagesOnlyUnresolvedReviews() {
        flyway.migrate();
        UUID owner = insertUserAndAccount(false);
        UUID account = jdbc.queryForObject("SELECT id FROM accounts", UUID.class);
        UUID wallet = UUID.randomUUID(), card = UUID.randomUUID(), auth = UUID.randomUUID();
        UUID purchase = UUID.randomUUID(), dispute = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO wallets (id,account_id,name,stripe_financial_account_id,currency,available_balance,is_deleted,created_at)
                VALUES (?,?,'Main','fa_test','USD',0,false,now())
                """, wallet, account);
        jdbc.update("""
                INSERT INTO card_holders (id,account_id,user_id,name,stripe_card_holder_id,status,is_deleted,created_at,
                    billing_address_line1,billing_city,billing_country,billing_state,billing_postal_code)
                VALUES (gen_random_uuid(),?,?,'Test','ich_test','active',false,now(),'Street','City','US','NY','12345')
                """, account, owner);
        jdbc.update("""
                INSERT INTO cards (id,card_holder_id,stripe_financial_account_id,user_id,stripe_card_id,brand,type,last4,
                    currency,exp_year,status,created_at,is_deleted,replacement_pending)
                SELECT ?,id,?,user_id,'ic_test','visa','virtual','4242','usd',2030,'canceled',now(),false,true FROM card_holders
                """, card, wallet);
        jdbc.update("""
                INSERT INTO authorizations (id,wallet_id,card_id,amount,currency,status,stripe_authorization_id,approved,created_at)
                VALUES (?,?,?,500,'usd','CLOSED','ia_test',true,now())
                """, auth, wallet, card);
        jdbc.update("""
                INSERT INTO transactions (id,wallet_id,card_id,authorization_id,amount,currency,direction,status,type,created_at)
                VALUES (?,?,?,?,-500,'usd','DEBIT','COMPLETED','CARD_TRANSACTION',now()),
                       (gen_random_uuid(),?,?,?,100,'usd','CREDIT','COMPLETED','CARD_REFUND',now())
                """, purchase, wallet, card, auth, wallet, card, auth);
        jdbc.update("""
                INSERT INTO disputes (id,wallet_id,transaction_id,amount,currency,status,stripe_dispute_id,created_at)
                VALUES (?,?,?,400,'usd','NEEDS_RESPONSE','idp_test',now())
                """, dispute, wallet, purchase);
        jdbc.update("""
                INSERT INTO subscriptions (id,user_id,account_id,plan_id,price_id,status,cancel_at_period_end,
                    current_period_start,created_at,stripe_subscription_id)
                SELECT gen_random_uuid(),?,?,id,default_price_id,'ACTIVE',false,now(),now(),'sub_test' FROM plans WHERE code='free'
                """, owner, account);
        jdbc.update("""
                INSERT INTO invoices (id,subscription_id,amount_paid,currency,status,stripe_invoice_id,created_at)
                SELECT gen_random_uuid(),id,0,'usd','OPEN','in_test',now() FROM subscriptions
                """);
        var reads = new FinancialInvestigation(JdbcClient.create(dataSource));
        assertThat(reads.reviews(false, null, null, 1, 10, "asc").total()).isEqualTo(2);
        jdbc.update("UPDATE invoices SET payment_failed_at=now()");
        assertThat(reads.reviews(false, account, null, 1, 10, "asc").items()).extracting(r -> r.issue())
                .containsExactlyInAnyOrder("CHECK_BILLING", "CHECK_REPLACEMENT", "CHECK_DISPUTE");
        assertThat(reads.reviews(false, account, null, 2, 2, "asc").items()).hasSize(1);
        assertThat(reads.activity(account,null,null,null,auth,null,null,1,10,"asc").items())
                .extracting(e -> e.event()).containsExactlyInAnyOrder("CARD_AUTHORIZATION","CARD_TRANSACTION","CARD_REFUND","DISPUTE");
        assertThat(reads.activity(UUID.randomUUID(),null,null,null,auth,null,null,1,10,"asc").total()).isZero();
        jdbc.update("UPDATE invoices SET status='PAID'");
        jdbc.update("UPDATE cards SET replacement_pending=false");
        jdbc.update("UPDATE disputes SET status='WON'");
        assertThat(reads.reviews(false, null, null, 1, 10, "asc").total()).isZero();
        jdbc.update("UPDATE transactions SET created_at='2025-05-01'");
        jdbc.update("UPDATE disputes SET created_at='2025-05-01'");
        jdbc.update("UPDATE authorizations SET approved=false, created_at='2025-05-01'");
        var day = java.time.LocalDate.of(2025, 5, 1);
        var summary = new AdminAnalyticsController(JdbcClient.create(dataSource)).overview(day, day).current();
        assertThat(summary.counts().declines()).isOne();
        assertThat(summary.counts().transactions()).isEqualTo(2);
        assertThat(summary.counts().refunds()).isOne();
        assertThat(summary.counts().disputes()).isOne();
        assertThat(summary.volume().get("USD")).isEqualByComparingTo("600");
        jdbc.update("""
                INSERT INTO transactions (id,wallet_id,amount,currency,direction,status,type,created_at)
                VALUES (gen_random_uuid(),?,-100,'eur','DEBIT','COMPLETED','CARD_TRANSACTION','2025-05-07 23:59:59'),
                       (gen_random_uuid(),?,-800,'usd','DEBIT','FAILED','CARD_TRANSACTION','2025-05-08')
                """, wallet, wallet);
        var weekly = new AdminAnalyticsController(JdbcClient.create(dataSource)).overview(day, day.plusDays(35)).current();
        assertThat(weekly.series()).extracting(p -> p.transactions()).containsExactly(3L, 1L, 0L, 0L, 0L, 0L);
        assertThat(weekly.series().get(0).volume().get("EUR")).isEqualByComparingTo("100");
        assertThat(weekly.series().get(0).volume().get("USD")).isEqualByComparingTo("600");
        assertThat(weekly.series().get(1).volume()).isEmpty();
        assertThat(weekly.counts().transactions()).isEqualTo(4);
    }

    @Test
    void unknownWithdrawalAppearsOnceThenLinksToTheReturnedMovement() {
        flyway.migrate();
        UUID owner = insertUserAndAccount(false);
        UUID account = jdbc.queryForObject("SELECT id FROM accounts", UUID.class);
        UUID wallet = UUID.randomUUID(), command = UUID.randomUUID(), transaction = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO wallets (id,account_id,name,stripe_financial_account_id,currency,available_balance,is_deleted,created_at)
                VALUES (?,?,'Main','fa_test','USD',0,false,now())
                """, wallet, account);
        jdbc.update("""
                INSERT INTO outbound_transfer_commands (id,wallet_id,external_account_id,request_key,amount,currency,
                    stripe_account_id,financial_account_id,destination_id,created_at)
                VALUES (?,?,gen_random_uuid(),gen_random_uuid(),500,'usd','acct_test','fa_test','ba_test',now())
                """, command, wallet);
        var reads = new FinancialInvestigation(JdbcClient.create(dataSource));
        assertThat(reads.reviews(false, null, null, 1, 10, "asc").items()).singleElement().satisfies(item -> {
            assertThat(item.id()).isEqualTo(command);
            assertThat(item.ownerId()).isEqualTo(owner);
            assertThat(item.issue()).isEqualTo("CHECK_TRANSFER");
        });
        assertThat(reads.reviews(true, account, null, 1, 10, "asc").total()).isZero();
        jdbc.update("UPDATE outbound_transfer_commands SET created_at=now()-interval '23 hours'");
        assertThat(reads.reviews(true, account, null, 1, 10, "asc").total()).isOne();
        assertThat(reads.reviews(false, UUID.randomUUID(), null, 1, 10, "desc").items()).isEmpty();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM outbound_transfer_commands", Long.class)).isOne();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM transactions", Long.class)).isZero();
        jdbc.update("UPDATE outbound_transfer_commands SET stripe_transfer_id='obt_test'");
        jdbc.update("""
                INSERT INTO transactions (id,wallet_id,stripe_object_id,amount,currency,direction,status,type,created_at)
                VALUES (?,?,'obt_test',-500,'usd','DEBIT','RETURNED','OUTBOUND_TRANSFER',now())
                """, transaction, wallet);
        for (UUID id : java.util.List.of(command, transaction)) {
            jdbc.update("""
                    INSERT INTO audit_logs (id,account_id,actor_name,actor_type,action,resource_type,resource_id,
                                            resource_name,changes,created_at)
                    VALUES (gen_random_uuid(),?,'Stripe','STRIPE',?,'TRANSFER',?,'Main','{}',now())
                    """, account, id.equals(command) ? "TRANSFER_REQUESTED" : "TRANSFER_RETURNED", id);
        }
        assertThat(reads.reviews(false, account, null, 1, 10, "asc").items()).isEmpty();
        assertThat(reads.transfers(account,null,null,wallet,null,null,null,"obt_test",1,10,"desc").items())
                .singleElement().satisfies(t -> {
                    assertThat(t.id()).isEqualTo(command);
                    assertThat(t.transactionId()).isEqualTo(transaction);
                    assertThat(t.status()).isEqualTo("RETURNED");
                    assertThat(t.reconcile()).isFalse();
                });
        assertThat(reads.activity(account,null,null,null,null,null,command,1,10,"asc").items())
                .extracting(e -> e.event()).containsExactlyInAnyOrder("TRANSFER_REQUESTED","OUTBOUND_TRANSFER","TRANSFER_RETURNED");
        jdbc.update("UPDATE transactions SET amount=-300");
        assertThat(reads.reviews(true, account, "AMOUNT_MISMATCH", 1, 10, "asc").total()).isOne();
    }

    @Test
    void existingSessionsAreUnverifiedAndAdminEventsAreAppendOnly() {
        Flyway.configure().dataSource(dataSource).schemas(schema).target("26").load().migrate();
        UUID owner = insertUserAndAccount(false);
        jdbc.update("""
                INSERT INTO auth_sessions (id, user_id, refresh_token_hash, expires_at, created_at)
                VALUES (?, ?, 'hash', now(), now())
                """, UUID.randomUUID(), owner);
        flyway.migrate();
        assertThat(jdbc.queryForObject("SELECT totp_verified FROM auth_sessions", Boolean.class)).isFalse();
        jdbc.update("""
                INSERT INTO admin_audit_events (id, request_id, actor_id, action, operation, outcome, reason, created_at)
                VALUES (?, ?, ?, 'admin.users.read', 'UserController.getUsers', 'SUCCESS', 'AUTHORIZED', now())
                """, UUID.randomUUID(), UUID.randomUUID(), owner);
        for (String sql : new String[]{"UPDATE admin_audit_events SET outcome = 'FAILED'",
                "DELETE FROM admin_audit_events", "TRUNCATE admin_audit_events"}) {
            assertThatThrownBy(() -> jdbc.execute(sql)).hasMessageContaining("append-only");
        }
    }

    @Test
    void auditHistoryRejectsChangesEvenForTableOwner() {
        flyway.migrate();
        UUID owner = insertUserAndAccount(false);
        jdbc.update("""
                INSERT INTO audit_logs (id, account_id, actor_id, actor_name, actor_type, action,
                                        resource_type, resource_id, resource_name, changes, created_at)
                SELECT ?, id, owner_id, 'Owner', 'USER', 'MEMBER_ADDED', 'MEMBER', ?, 'Member', '{}', now()
                FROM accounts WHERE owner_id = ?
                """, UUID.randomUUID(), UUID.randomUUID(), owner);
        for (String sql : new String[]{"UPDATE audit_logs SET actor_name = 'Other'", "DELETE FROM audit_logs",
                "TRUNCATE audit_logs, notifications"}) {
            assertThatThrownBy(() -> jdbc.execute(sql)).hasMessageContaining("append-only");
        }
        var memberId = UUID.randomUUID();
        jdbc.update("INSERT INTO members (id, account_id, user_id, role) SELECT ?, id, owner_id, 'OWNER' FROM accounts", memberId);
        var insert = """
                INSERT INTO notifications (id, account_id, recipient_id, audit_log_id, audience, created_at)
                SELECT ?, account_id, ?, id, 'MANAGEMENT', now() FROM audit_logs
                """;
        jdbc.update(insert, UUID.randomUUID(), memberId);
        assertThatThrownBy(() -> jdbc.update(insert, UUID.randomUUID(), memberId))
                .isInstanceOf(org.springframework.dao.DuplicateKeyException.class);
        jdbc.update("DELETE FROM members WHERE id = ?", memberId);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM notifications", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("SELECT actor_name FROM audit_logs", String.class)).isEqualTo("Owner");
    }

    @Test
    void invoiceMigrationRetainsHistoricalPaymentsWithoutGuessingBalances() {
        Flyway.configure().dataSource(dataSource).schemas(schema).target("20").load().migrate();
        UUID owner = insertUserAndAccount(false);
        UUID account = jdbc.queryForObject("SELECT id FROM accounts WHERE owner_id = ?", UUID.class, owner);
        UUID subscription = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO subscriptions (id, user_id, account_id, plan_id, price_id, status,
                     cancel_at_period_end, current_period_start, created_at, stripe_subscription_id)
                SELECT ?, ?, ?, id, default_price_id, 'CANCELED', false, now(), now(), 'sub_historical'
                FROM plans WHERE code = 'free'
                """, subscription, owner, account);
        jdbc.update("""
                INSERT INTO invoices (id, subscription_id, amount_paid, currency, status, stripe_invoice_id, created_at)
                VALUES (?, ?, 1200, 'usd', 'PAID', 'in_historical', now())
                """, UUID.randomUUID(), subscription);

        assertThat(flyway.migrate().migrationsExecuted).isEqualTo(LATEST - 20);
        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM invoices WHERE subscription_id = ? AND amount_paid = 1200
                  AND invoice_number IS NULL AND amount_due IS NULL AND amount_remaining IS NULL
                """, Integer.class, subscription)).isOne();
        assertThat(jdbc.update("UPDATE invoices SET invoice_pdf = repeat('a', 500) WHERE subscription_id = ?",
                subscription)).isOne();
    }

    @Test
    void sessionMetadataPreservesExistingLogins() {
        Flyway.configure().dataSource(dataSource).schemas(schema).target("19").load().migrate();
        UUID userId = insertUserAndAccount(false);
        UUID id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO auth_sessions (id, user_id, refresh_token_hash, expires_at, created_at)
                VALUES (?, ?, 'hash', now() + interval '30 days', now())
                """, id, userId);
        assertThat(flyway.migrate().migrationsExecuted).isEqualTo(LATEST - 19);
        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM auth_sessions WHERE id = ? AND user_id = ?
                  AND refresh_token_hash = 'hash' AND revoked_at IS NULL
                  AND browser IS NULL AND operating_system IS NULL AND device_type IS NULL
                  AND last_active_at IS NULL
                """, Integer.class, id, userId)).isOne();
    }

    @Test
    void freshDatabaseMigratesValidatesAndPreservesDataOnRestart() {
        assertThat(flyway.migrate().migrationsExecuted).isEqualTo(LATEST);
        validateEntities();
        assertThat(jdbc.queryForObject("""
                SELECT is_nullable FROM information_schema.columns
                WHERE table_schema = current_schema()
                  AND table_name = 'outbound_transfer_commands' AND column_name = 'description'
                """, String.class)).isEqualTo("YES");
        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM plans
                 WHERE code = 'enterprise' AND name = 'Enterprise' AND active
                   AND status = 'PUBLISHED' AND default_price_id IS NULL AND stripe_plan_id IS NULL
                """, Integer.class)).isEqualTo(1);
        UUID userId = insertUserAndAccount(false);
        jdbc.update("UPDATE users SET phone_number = NULL WHERE id = ?", userId);
        assertThat(jdbc.queryForObject("SELECT phone_number FROM users WHERE id = ?", String.class, userId)).isNull();
        assertThat(flyway.migrate().migrationsExecuted).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM accounts WHERE owner_id = ?", Integer.class, userId)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM flyway_schema_history WHERE success", Integer.class)).isEqualTo(LATEST);
    }

    @Test
    void existingDatabaseRequiresExplicitBaselineAndRetainsRelationships() {
        new ResourceDatabasePopulator(new ClassPathResource("db/migration/V1__initial_schema.sql")).execute(dataSource);
        UUID userId = insertUserAndAccount(true);
        assertThatThrownBy(() -> flyway.migrate()).hasMessageContaining("non-empty schema");
        flyway.baseline();
        assertThat(flyway.migrate().migrationsExecuted).isEqualTo(LATEST - 1);
        validateEntities();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM accounts WHERE owner_id = ?", Integer.class, userId)).isEqualTo(1);
    }

    @Test
    void disputeMigrationPreservesExistingCasesAndAddsAUniqueSubmissionPerPurchase() {
        Flyway.configure().dataSource(dataSource).schemas(schema).target("18").load().migrate();
        UUID owner = insertUserAndAccount(false);
        UUID account = jdbc.queryForObject("SELECT id FROM accounts WHERE owner_id = ?", UUID.class, owner);
        UUID wallet = UUID.randomUUID();
        UUID purchase = UUID.randomUUID();
        UUID dispute = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO wallets (id, account_id, name, stripe_financial_account_id, currency,
                                     available_balance, is_deleted, created_at)
                VALUES (?, ?, 'Operations', 'fa_dispute', 'USD', 0, false, now())
                """, wallet, account);
        jdbc.update("""
                INSERT INTO transactions (id, wallet_id, amount, currency, direction, status, type)
                VALUES (?, ?, -1000, 'usd', 'DEBIT', 'COMPLETED', 'CARD_TRANSACTION')
                """, purchase, wallet);
        jdbc.update("""
                INSERT INTO disputes (id, transaction_id, wallet_id, amount, currency, reason, status, stripe_dispute_id)
                VALUES (?, ?, ?, 1000, 'usd', 'fraudulent', 'NEEDS_RESPONSE', 'idp_existing')
                """, dispute, purchase, wallet);

        assertThat(flyway.migrate().migrationsExecuted).isEqualTo(LATEST - 18);
        assertThat(jdbc.queryForObject("SELECT stripe_dispute_id FROM disputes WHERE id = ?", String.class, dispute))
                .isEqualTo("idp_existing");
        assertThat(jdbc.update("UPDATE disputes SET status = 'EXPIRED' WHERE id = ?", dispute)).isOne();
        String insert = """
                INSERT INTO dispute_submissions (transaction_id, operation_id, submit_requested, amount, reason)
                VALUES (?, ?, true, 1000, 'fraudulent')
                """;
        jdbc.update(insert, purchase, UUID.randomUUID());
        assertThatThrownBy(() -> jdbc.update(insert, purchase, UUID.randomUUID()))
                .isInstanceOf(org.springframework.dao.DuplicateKeyException.class);
    }

    @Test
    void upgradeBackfillsDistinctPublicIdsAndPreservesMemberships() {
        Flyway.configure().dataSource(dataSource).schemas(schema).target("11").load().migrate();
        UUID owner = UUID.randomUUID();
        UUID other = UUID.randomUUID();
        UUID account = UUID.randomUUID();
        UUID member = UUID.randomUUID();
        String insertUser = """
                INSERT INTO users (id, first_name, last_name, email, password, is_activated, is_deleted, created_at)
                VALUES (?, 'Test', 'User', ?, 'hashed', true, false, now())
                """;
        jdbc.update(insertUser, owner, "owner@example.com");
        jdbc.update(insertUser, other, "member@example.com");
        jdbc.update("INSERT INTO accounts (id, owner_id, connect_account_id, is_deleted, created_at) VALUES (?, ?, 'acct_test', false, now())", account, owner);
        jdbc.update("INSERT INTO members (id, account_id, user_id, role) VALUES (?, ?, ?, 'MEMBER')", member, account, other);

        assertThat(flyway.migrate().migrationsExecuted).isEqualTo(LATEST - 11);
        String ownerPublicId = jdbc.queryForObject("SELECT public_id FROM users WHERE id = ?", String.class, owner);
        assertThat(ownerPublicId).matches("test-user-[0-9]+");
        assertThat(jdbc.queryForObject("SELECT public_id FROM users WHERE id = ?", String.class, other))
                .matches("test-user-[0-9]+").isNotEqualTo(ownerPublicId);
        assertThat(jdbc.queryForObject("SELECT display_name FROM members WHERE id = ?", String.class, member)).isNull();
        assertThatThrownBy(() -> jdbc.update("UPDATE users SET public_id = ? WHERE id = ?", ownerPublicId, other))
                .isInstanceOf(org.springframework.dao.DuplicateKeyException.class);
        validateEntities();
    }

    @Test
    void freePlanSupportsLocalSubscriptionsAndPreventsDuplicateActiveProvisioning() {
        flyway.migrate();
        UUID userId = insertUserAndAccount(false);
        UUID accountId = jdbc.queryForObject("SELECT id FROM accounts WHERE owner_id = ?", UUID.class, userId);
        UUID planId = jdbc.queryForObject("SELECT id FROM plans WHERE code = 'free'", UUID.class);
        UUID priceId = jdbc.queryForObject("SELECT default_price_id FROM plans WHERE id = ?", UUID.class, planId);
        assertThat(jdbc.queryForObject("SELECT unit_amount FROM prices WHERE id = ?", Long.class, priceId)).isZero();
        String insert = """
                INSERT INTO subscriptions (id, user_id, account_id, plan_id, price_id, status,
                    current_period_start, created_at, cancel_at_period_end)
                VALUES (?, ?, ?, ?, ?, 'ACTIVE', now(), now(), false)
                """;
        jdbc.update(insert, UUID.randomUUID(), userId, accountId, planId, priceId);
        assertThatThrownBy(() -> jdbc.update(insert, UUID.randomUUID(), userId, accountId, planId, priceId))
                .isInstanceOf(org.springframework.dao.DuplicateKeyException.class);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM subscriptions WHERE stripe_subscription_id IS NULL AND current_period_end IS NULL", Integer.class))
                .isEqualTo(1);
    }

    @Test
    void pendingSubscriptionOperationsAllowOnlyOnePerAccount() {
        flyway.migrate();
        UUID userId = insertUserAndAccount(false);
        UUID accountId = jdbc.queryForObject(
                "SELECT id FROM accounts WHERE owner_id = ?", UUID.class, userId);
        UUID planId = jdbc.queryForObject(
                "SELECT id FROM plans WHERE code = 'free'", UUID.class);
        String insert = """
                INSERT INTO pending_subscription_operations
                    (id, account_id, user_id, plan_id, type, created_at)
                VALUES (?, ?, ?, ?, 'CHECKOUT', now())
                """;
        jdbc.update(insert, UUID.randomUUID(), accountId, userId, planId);

        assertThatThrownBy(() -> jdbc.update(
                insert, UUID.randomUUID(), accountId, userId, planId))
                .isInstanceOf(org.springframework.dao.DuplicateKeyException.class);
    }

    @Test
    void walletMigrationPreservesExistingAmountsAndSupportsLargeBalances() {
        Flyway.configure().dataSource(dataSource).schemas(schema).target("2").load().migrate();
        UUID userId = insertUserAndAccount(true);
        UUID accountId = jdbc.queryForObject("SELECT id FROM accounts WHERE owner_id = ?", UUID.class, userId);
        UUID walletId = UUID.randomUUID();
        jdbc.update("INSERT INTO wallets (id, account_id, name, stripe_financial_account_id, available_balance, is_deleted, created_at) VALUES (?, ?, 'Expenses', 'fa_test', 12345, false, now())", walletId, accountId);
        assertThat(flyway.migrate().migrationsExecuted).isEqualTo(LATEST - 2);
        assertThat(jdbc.queryForObject("SELECT available_balance FROM wallets WHERE id = ?", Long.class, walletId)).isEqualTo(12345L);
        assertThat(jdbc.queryForObject("SELECT currency FROM wallets WHERE id = ?", String.class, walletId)).isEqualTo("USD");
        jdbc.update("UPDATE wallets SET available_balance = ? WHERE id = ?", 3_000_000_000L, walletId);
        assertThat(jdbc.queryForObject("SELECT available_balance FROM wallets WHERE id = ?", Long.class, walletId)).isEqualTo(3_000_000_000L);
        assertThatThrownBy(() -> jdbc.update("UPDATE wallets SET currency = 'EUR' WHERE id = ?", walletId))
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("UPDATE wallets SET currency = NULL WHERE id = ?", walletId))
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
        validateEntities();
    }

    @Test
    void merchantMigrationLeavesHistoricalValuesUnknownAndStoresOriginalAmounts() {
        Flyway.configure().dataSource(dataSource).schemas(schema).target("3").load().migrate();
        UUID userId = insertUserAndAccount(true);
        UUID accountId = jdbc.queryForObject("SELECT id FROM accounts WHERE owner_id = ?", UUID.class, userId);
        UUID walletId = UUID.randomUUID();
        UUID transactionId = UUID.randomUUID();
        jdbc.update("INSERT INTO wallets (id, account_id, name, stripe_financial_account_id, available_balance, currency, is_deleted, created_at) VALUES (?, ?, 'Expenses', 'fa_test', 12345, 'USD', false, now())", walletId, accountId);
        jdbc.update("INSERT INTO transactions (id, wallet_id, type, amount, currency, direction, status) VALUES (?, ?, 'CARD_TRANSACTION', -1000, 'usd', 'DEBIT', 'COMPLETED')", transactionId, walletId);
        assertThat(flyway.migrate().migrationsExecuted).isEqualTo(LATEST - 3);
        UUID withdrawalId = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO transactions (id, wallet_id, type, amount, currency, direction, status)
                VALUES (?, ?, 'OUTBOUND_TRANSFER', -500, 'usd', 'DEBIT', 'COMPLETED')
                """, withdrawalId, walletId);
        jdbc.update("UPDATE transactions SET status = 'RETURNED' WHERE id = ?", withdrawalId);
        assertThat(jdbc.queryForObject("SELECT status FROM transactions WHERE id = ?", String.class,
                withdrawalId)).isEqualTo("RETURNED");
        assertThat(jdbc.queryForObject("SELECT merchant_amount FROM transactions WHERE id = ?", Long.class, transactionId)).isNull();
        assertThat(jdbc.queryForObject("SELECT merchant_currency FROM transactions WHERE id = ?", String.class, transactionId)).isNull();
        jdbc.update("UPDATE transactions SET merchant_amount = ?, merchant_currency = 'jpy' WHERE id = ?", -3_000_000_000L, transactionId);
        assertThat(jdbc.queryForObject("SELECT merchant_amount FROM transactions WHERE id = ?", Long.class, transactionId)).isEqualTo(-3_000_000_000L);
        assertThat(jdbc.queryForObject("SELECT merchant_currency FROM transactions WHERE id = ?", String.class, transactionId)).isEqualTo("jpy");
        assertThat(jdbc.queryForObject("SELECT amount FROM transactions WHERE id = ?", Long.class, transactionId)).isEqualTo(-1000L);
        assertThat(jdbc.queryForObject("SELECT currency FROM transactions WHERE id = ?", String.class, transactionId)).isEqualTo("usd");
        validateEntities();
    }

    @Test
    void sessionMigrationPreservesUsersAndPersistsRevocation() {
        Flyway.configure().dataSource(dataSource).schemas(schema).target("4").load().migrate();
        UUID userId = insertUserAndAccount(true);
        assertThat(flyway.migrate().migrationsExecuted).isEqualTo(LATEST - 4);
        UUID sessionId = UUID.randomUUID();
        jdbc.update("INSERT INTO auth_sessions (id, user_id, refresh_token_hash, expires_at, created_at) VALUES (?, ?, ?, now() + interval '30 days', now())",
                sessionId, userId, "a".repeat(64));
        jdbc.update("UPDATE auth_sessions SET revoked_at = now() WHERE id = ?", sessionId);
        assertThat(jdbc.queryForObject("SELECT revoked_at IS NOT NULL FROM auth_sessions WHERE id = ?", Boolean.class, sessionId)).isTrue();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM users WHERE id = ?", Integer.class, userId)).isEqualTo(1);
        validateEntities();
    }

    @Test
    void phoneMigrationNormalizesAndEnforcesCanonicalUniqueness() {
        Flyway.configure().dataSource(dataSource).schemas(schema).target("9").load().migrate();
        UUID user = insertUserAndAccount(true);
        jdbc.update("UPDATE users SET phone_number = '+48 (512) 345-678' WHERE id = ?", user);
        assertThat(flyway.migrate().migrationsExecuted).isEqualTo(LATEST - 9);
        assertThat(jdbc.queryForObject("SELECT phone_number FROM users WHERE id = ?", String.class, user)).isEqualTo("+48512345678");
        assertThatThrownBy(() -> jdbc.update("UPDATE users SET phone_number = '512345678' WHERE id = ?", user))
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
        jdbc.update("UPDATE users SET phone_number = NULL WHERE id = ?", user);
        validateEntities();
    }

    @Test
    void phoneMigrationReportsAllProblemsWithoutChangingData() throws Exception {
        Flyway.configure().dataSource(dataSource).schemas(schema).target("9").load().migrate();
        UUID first = insertUserAndAccount(true);
        UUID second = UUID.randomUUID();
        UUID invalid = UUID.randomUUID();
        jdbc.update("UPDATE users SET phone_number = '+48 (512) 345-678' WHERE id = ?", first);
        jdbc.update("INSERT INTO users (id, first_name, last_name, email, phone_number, password, is_activated, is_deleted, created_at) VALUES (?, 'Test', 'User', 'second@example.com', '+48512345678', 'hashed', false, false, now())", second);
        jdbc.update("INSERT INTO users (id, first_name, last_name, email, phone_number, password, is_activated, is_deleted, created_at) VALUES (?, 'Test', 'User', 'invalid@example.com', '512345678', 'hashed', false, false, now())", invalid);
        assertThatThrownBy(() -> flyway.migrate()).hasStackTraceContaining(first.toString()).hasStackTraceContaining(second.toString()).hasStackTraceContaining(invalid.toString());
        assertThat(jdbc.queryForObject("SELECT phone_number FROM users WHERE id = ?", String.class, first)).isEqualTo("+48 (512) 345-678");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM pg_constraint WHERE conrelid = 'users'::regclass AND conname = 'users_phone_number_key'", Integer.class)).isEqualTo(1);
        jdbc.update("UPDATE users SET phone_number = NULL WHERE id IN (?, ?)", second, invalid);
        assertThat(flyway.migrate().migrationsExecuted).isEqualTo(LATEST - 9);
        assertThat(jdbc.queryForObject("SELECT phone_number FROM users WHERE id = ?", String.class, first)).isEqualTo("+48512345678");
    }

    @Test
    void incompatibleSchemaFailsHibernateValidation() {
        flyway.migrate();
        jdbc.execute("ALTER TABLE users DROP COLUMN first_name");
        assertThatThrownBy(this::validateEntities).hasStackTraceContaining("first_name");
    }
}
