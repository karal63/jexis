package com.jexis.jexis_backend.stripe.application.useCases;

import com.stripe.StripeClient;
import com.stripe.model.Customer;
import com.stripe.model.Invoice;
import com.stripe.model.InvoiceCollection;
import com.stripe.model.Subscription;
import com.stripe.model.SubscriptionCollection;
import com.stripe.param.InvoiceListParams;
import com.stripe.param.SubscriptionListParams;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class IsStripePaymentMethodInUseUseCaseTest {
    private final StripeClient client = mock(StripeClient.class, RETURNS_DEEP_STUBS);
    private final GetStripeCustomerUseCase getCustomer = mock(GetStripeCustomerUseCase.class);
    private final IsStripePaymentMethodInUseUseCase isInUse = new IsStripePaymentMethodInUseUseCase(client, getCustomer);
    private final SubscriptionCollection subscriptions = mock(SubscriptionCollection.class);
    private final InvoiceCollection invoices = mock(InvoiceCollection.class);
    private final Customer.InvoiceSettings customerDefaults = new Customer.InvoiceSettings();

    @BeforeEach
    void setUp() throws Exception {
        var customer = new Customer();
        customer.setInvoiceSettings(customerDefaults);
        when(getCustomer.execute("cus_payer")).thenReturn(customer);
        when(client.v1().subscriptions().list(any(SubscriptionListParams.class))).thenReturn(subscriptions);
        when(client.v1().invoices().list(any(InvoiceListParams.class))).thenReturn(invoices);
        when(subscriptions.autoPagingIterable()).thenReturn(List.of());
        when(invoices.autoPagingIterable()).thenReturn(List.of());
    }

    @Test
    void protectsTheCustomerDefaultWhenASubscriptionInheritsIt() {
        var subscription = new Subscription();
        subscription.setStatus("active");
        subscription.setCollectionMethod("charge_automatically");
        customerDefaults.setDefaultPaymentMethod("pm_default");
        when(subscriptions.autoPagingIterable()).thenReturn(List.of(subscription));

        assertThat(isInUse.execute("cus_payer", "pm_default")).isTrue();
    }

    @Test
    void allowsRemovalWhenOnlyACanceledSubscriptionReferencesTheCard() {
        var subscription = new Subscription();
        subscription.setStatus("canceled");
        subscription.setDefaultPaymentMethod("pm_old");
        when(subscriptions.autoPagingIterable()).thenReturn(List.of(subscription));

        assertThat(isInUse.execute("cus_payer", "pm_old")).isFalse();
    }

    @Test
    void protectsAnInvoiceCardEvenWhenTheSubscriptionUsesAnotherCard() {
        var subscription = new Subscription();
        subscription.setStatus("active");
        subscription.setDefaultPaymentMethod("pm_new");
        var invoice = new Invoice();
        invoice.setDefaultPaymentMethod("pm_old");
        when(subscriptions.autoPagingIterable()).thenReturn(List.of(subscription));
        when(invoices.autoPagingIterable()).thenReturn(List.of(invoice));

        assertThat(isInUse.execute("cus_payer", "pm_old")).isTrue();
    }
}
