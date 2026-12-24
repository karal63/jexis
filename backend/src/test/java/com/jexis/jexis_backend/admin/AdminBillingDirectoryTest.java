package com.jexis.jexis_backend.admin;

import com.jexis.jexis_backend.invoice.domain.enums.InvoiceStatus;
import com.jexis.jexis_backend.subscription.domain.enums.SubscriptionStatus;
import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import static org.junit.jupiter.api.Assertions.*;

class AdminBillingDirectoryTest {
    @Test
    void scopesRecordsAndIncludesTheWholeLastDay() {
        var db = JdbcClient.create(new DriverManagerDataSource(
                "jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=PostgreSQL;DB_CLOSE_DELAY=-1;NON_KEYWORDS=INTERVAL"));
        db.sql("""
                create table accounts(id uuid, first_name varchar, last_name varchar, is_deleted boolean);
                create table plans(id uuid, name varchar);
                create table prices(id uuid, unit_amount bigint, currency varchar, interval varchar, interval_count int);
                create table subscriptions(id uuid, account_id uuid, user_id uuid, plan_id uuid, price_id uuid,
                  stripe_subscription_id varchar, status varchar, created_at timestamp, current_period_start timestamp,
                  current_period_end timestamp, cancel_at_period_end boolean, canceled_at timestamp, scheduled_plan_id uuid,
                  stripe_schedule_id varchar, updated_at timestamp);
                create table invoices(id uuid, subscription_id uuid, stripe_invoice_id varchar, invoice_number varchar,
                  status varchar, currency varchar, amount_due bigint, amount_paid bigint, amount_remaining bigint,
                  created_at timestamp, payment_failed_at timestamp with time zone);
                insert into accounts values(random_uuid(),'A%','Shop',false), (random_uuid(),'ABC','Shop',false);
                insert into plans values(random_uuid(),'Pro');
                insert into prices values(random_uuid(),500,'usd','month',1);
                insert into subscriptions select random_uuid(),a.id,random_uuid(),p.id,r.id,'sub_1','PAST_DUE',
                  '2026-03-01 23:59:59',current_timestamp,null,false,null,null,null,current_timestamp
                  from accounts a, plans p, prices r;
                insert into invoices select random_uuid(),id,'in_1',null,'OPEN','usd',500,0,500,
                  '2026-03-01 23:59:59',current_timestamp from subscriptions;
                insert into invoices select random_uuid(),id,'in_2',null,'OPEN','usd',500,0,500,
                  '2026-03-02 00:00:00',null from subscriptions;
                """).update();
        var api = new AdminBillingController(db);
        var day = LocalDate.of(2026, 3, 1);
        var page = api.subscriptions(null, null, null, SubscriptionStatus.PAST_DUE, day, day, "A%25", 1, 20, "desc");
        assertEquals(1, page.total());
        var sub = page.items().get(0);
        assertEquals("A% Shop", sub.company());
        var invoices = api.invoices(sub.accountId(), null, null, InvoiceStatus.OPEN, day, day, null, 1, 20, "desc");
        assertEquals(1, invoices.total());
        var invoice = invoices.items().get(0);
        assertFalse(invoice.latestOpen());
        assertNotNull(invoice.paymentFailedAt());
        assertEquals(sub.id(), invoice.subscriptionId());
        assertEquals(0, api.invoices(UUID.randomUUID(), invoice.id(), null, null, null, null, null, 1, 20, "asc").total());
        var newest = api.invoices(null, null, sub.id(), null, null, null, null, 1, 1, "desc");
        assertEquals(2, newest.pages());
        assertTrue(newest.items().get(0).latestOpen());
        assertThrows(AdminQuery.InvalidQuery.class,
                () -> api.invoices(null, null, null, null, day, day.minusDays(1), null, 1, 20, "desc"));
    }
}
