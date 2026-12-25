package com.jexis.jexis_backend.admin;

import com.jexis.jexis_backend.account.application.useCases.*;
import com.jexis.jexis_backend.account.domain.entities.Account;
import com.jexis.jexis_backend.audit.application.SubscriptionAudit;
import com.jexis.jexis_backend.invoice.domain.entities.Invoice;
import com.jexis.jexis_backend.invoice.domain.enums.InvoiceStatus;
import com.jexis.jexis_backend.invoice.infrastructure.InvoiceRepository;
import com.jexis.jexis_backend.plan.application.useCases.GetPublicPlansUseCase;
import com.jexis.jexis_backend.plan.domain.entities.Price;
import com.jexis.jexis_backend.stripe.application.useCases.subscription.GetStripeSubscriptionUseCase;
import com.jexis.jexis_backend.subscription.application.useCases.HandleExistingSubscriptionUseCase;
import com.jexis.jexis_backend.subscription.domain.entities.Subscription;
import com.jexis.jexis_backend.subscription.domain.enums.SubscriptionStatus;
import com.jexis.jexis_backend.subscription.infrastructure.SubscriptionRepository;
import com.stripe.StripeClient;
import com.stripe.param.SubscriptionUpdateParams;
import com.stripe.net.RequestOptions;
import com.stripe.param.InvoicePayParams;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.Test;

import static com.jexis.jexis_backend.admin.AdminActionController.Reason.CUSTOMER_REQUEST;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class AdminBillingActionsTest {
    private final SubscriptionRepository subscriptions = mock(SubscriptionRepository.class);
    private final InvoiceRepository invoices = mock(InvoiceRepository.class);
    private final CheckAccountResourceLimitUseCase limits = mock(CheckAccountResourceLimitUseCase.class);
    private final GetStripeSubscriptionUseCase remote = mock(GetStripeSubscriptionUseCase.class);
    private final StripeClient stripe = mock(StripeClient.class, RETURNS_DEEP_STUBS);
    private final AdminBillingActions api = new AdminBillingActions(mock(LockAccountUseCase.class), subscriptions,
            invoices, limits, mock(GetPublicPlansUseCase.class), mock(HandleExistingSubscriptionUseCase.class),
            remote, stripe, mock(SubscriptionAudit.class));
    private final UUID account = UUID.randomUUID();
    private final UUID id = UUID.randomUUID();
    private final Subscription sub = new Subscription();

    @Test
    void refusesStaleOrAmbiguousSchedulesAndDoesNotRecordCancellationOnTimeout() throws Exception {
        sub.setAccount(new Account());
        sub.getAccount().setId(account);
        sub.setId(id);
        sub.setStripeSubscriptionId("sub_1");
        sub.setStatus(SubscriptionStatus.ACTIVE);
        sub.setPrice(new Price());
        sub.getPrice().setId(UUID.randomUUID());
        sub.getPrice().setStripePriceId("price_1");
        sub.setCurrentPeriodEnd(LocalDateTime.of(2027, 1, 1, 0, 0));
        when(subscriptions.findById(id)).thenReturn(Optional.of(sub));
        var request = new AdminBillingActions.Request(AdminBillingActions.Operation.CANCEL,
                sub.getCurrentPeriodEnd(), sub.getPrice().getId(), null, null, null);
        when(limits.eligibleSubscriptionIds(account)).thenReturn(List.of()).thenReturn(List.of(id, UUID.randomUUID())).thenReturn(List.of(id));
        for (int i = 0; i < 2; i++)
            assertThrows(BillingConflict.class, () -> api.schedule(account, id, request, CUSTOMER_REQUEST));
        sub.setUpdatedAt(LocalDateTime.now());
        assertThrows(BillingConflict.class, () -> api.schedule(account, id, request, CUSTOMER_REQUEST));
        verifyNoInteractions(remote, stripe);
        sub.setUpdatedAt(null);
        var live = mock(com.stripe.model.Subscription.class, RETURNS_DEEP_STUBS);
        var item = mock(com.stripe.model.SubscriptionItem.class, RETURNS_DEEP_STUBS);
        when(live.getItems().getData()).thenReturn(List.of(item));
        when(live.getStatus()).thenReturn("active");
        when(live.getCancelAtPeriodEnd()).thenReturn(false);
        when(item.getPrice().getId()).thenReturn("price_1");
        when(item.getCurrentPeriodEnd()).thenReturn(sub.getCurrentPeriodEnd().toEpochSecond(ZoneOffset.UTC));
        when(remote.execute("sub_1")).thenReturn(live);
        when(stripe.v1().subscriptions().update(eq("sub_1"), any(SubscriptionUpdateParams.class)))
                .thenThrow(new IllegalStateException("timeout"));
        assertThrows(IllegalStateException.class, () -> api.schedule(account, id, request, CUSTOMER_REQUEST));
        assertFalse(sub.isCancelAtPeriodEnd());
    }

    @Test
    void checksLiveInvoiceAndSubmitsOnlyTheConfirmedBalanceWithAnIdempotencyKey() throws Exception {
        sub.setId(id);
        sub.setStripeSubscriptionId("sub_1");
        sub.setStatus(SubscriptionStatus.PAST_DUE);
        when(subscriptions.findNonTerminalPaidSubscriptions(account)).thenReturn(List.of(sub));
        var invoice = new Invoice(sub, "in_1", 0L, "usd", InvoiceStatus.OPEN, null, null);
        invoice.setId(UUID.randomUUID());
        invoice.setAmountRemaining(500L);
        when(invoices.findFirstBySubscriptionIdAndStatusOrderByCreatedAtDescIdDesc(id, InvoiceStatus.OPEN))
                .thenReturn(Optional.of(invoice));
        var liveSub = mock(com.stripe.model.Subscription.class);
        when(remote.execute("sub_1")).thenReturn(liveSub);
        when(liveSub.getStatus()).thenReturn("past_due");
        when(liveSub.getLatestInvoice()).thenReturn("in_1");
        var service = stripe.v1().invoices();
        var live = mock(com.stripe.model.Invoice.class, RETURNS_DEEP_STUBS);
        when(service.retrieve("in_1")).thenReturn(live);
        when(live.getStatus()).thenReturn("open");
        when(live.getCurrency()).thenReturn("usd");
        when(live.getAmountRemaining()).thenReturn(300L, 500L);
        when(live.getParent().getSubscriptionDetails().getSubscription()).thenReturn("sub_1");
        when(live.getAttemptCount()).thenReturn(2L);
        var retry = new AdminBillingActions.Retry(id, 500L, "usd");
        assertThrows(BillingConflict.class, () -> api.retry(account, invoice.getId(), retry, CUSTOMER_REQUEST));
        var response = api.retry(account, invoice.getId(), retry, CUSTOMER_REQUEST);
        assertEquals(202, response.getStatusCode().value());
        var key = "admin-retry-" + invoice.getId() + "-2";
        verify(service).pay(eq("in_1"), any(InvoicePayParams.class),
                argThat((RequestOptions options) -> key.equals(options.getIdempotencyKey())));
        assertEquals(InvoiceStatus.OPEN, invoice.getStatus());
    }

    @Test
    void neverRetriesAnOlderInvoiceOrChangedBalance() {
        sub.setId(id);
        sub.setStatus(SubscriptionStatus.PAST_DUE);
        when(subscriptions.findNonTerminalPaidSubscriptions(account)).thenReturn(List.of(sub));
        var invoice = new Invoice();
        invoice.setId(UUID.randomUUID());
        invoice.setAmountRemaining(500L);
        invoice.setCurrency("usd");
        when(invoices.findFirstBySubscriptionIdAndStatusOrderByCreatedAtDescIdDesc(id, InvoiceStatus.OPEN))
                .thenReturn(Optional.of(invoice));
        var retry = new AdminBillingActions.Retry(id, 500L, "usd");
        assertThrows(BillingConflict.class, () -> api.retry(account, UUID.randomUUID(), retry, CUSTOMER_REQUEST));
        invoice.setAmountRemaining(400L);
        assertThrows(BillingConflict.class, () -> api.retry(account, invoice.getId(), retry, CUSTOMER_REQUEST));
        verifyNoInteractions(stripe);
    }
}
