package com.jexis.jexis_backend.stripe.application.useCases;

import com.stripe.StripeClient;
import com.stripe.exception.StripeException;
import com.stripe.model.Invoice;
import com.stripe.model.Subscription;
import com.stripe.param.InvoiceListParams;
import com.stripe.param.SubscriptionListParams;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class IsStripePaymentMethodInUseUseCase {
    private final StripeClient client;
    private final GetStripeCustomerUseCase getStripeCustomerUseCase;

    public boolean execute(String customerId, String paymentMethodId) {
        var settings = getStripeCustomerUseCase.execute(customerId).getInvoiceSettings();
        boolean customerDefault = settings != null && paymentMethodId.equals(settings.getDefaultPaymentMethod());
        var subscriptionParams = SubscriptionListParams.builder()
                .setCustomer(customerId)
                .setStatus(SubscriptionListParams.Status.ALL)
                .setLimit(100L)
                .build();
        try {
            Map<String, Subscription> subscriptions = new HashMap<>();
            for (var subscription : client.v1().subscriptions().list(subscriptionParams).autoPagingIterable()) {
                subscriptions.put(subscription.getId(), subscription);
                boolean canStillBill = !"canceled".equals(subscription.getStatus())
                        && !"incomplete_expired".equals(subscription.getStatus());
                if (canStillBill && (paymentMethodId.equals(subscription.getDefaultPaymentMethod())
                        || (customerDefault && !hasOwnDefault(subscription)
                        && "charge_automatically".equals(subscription.getCollectionMethod())))) {
                    return true;
                }
            }

            for (var status : List.of(InvoiceListParams.Status.OPEN, InvoiceListParams.Status.DRAFT)) {
                var invoiceParams = InvoiceListParams.builder()
                        .setCustomer(customerId)
                        .setStatus(status)
                        .setLimit(100L)
                        .build();
                for (var invoice : client.v1().invoices().list(invoiceParams).autoPagingIterable()) {
                    if (invoiceUsesMethod(invoice, subscriptions, paymentMethodId, customerDefault)) {
                        return true;
                    }
                }
            }
            return false;
        } catch (StripeException e) {
            throw new IllegalStateException("Failed to check whether the Stripe payment method is in use", e);
        }
    }

    private boolean invoiceUsesMethod(Invoice invoice, Map<String, Subscription> subscriptions,
            String paymentMethodId, boolean customerDefault) {
        if (invoice.getDefaultPaymentMethod() != null || invoice.getDefaultSource() != null) {
            return paymentMethodId.equals(invoice.getDefaultPaymentMethod());
        }
        var parent = invoice.getParent();
        var details = parent == null ? null : parent.getSubscriptionDetails();
        var subscription = details == null ? null : subscriptions.get(details.getSubscription());
        if (subscription != null && hasOwnDefault(subscription)) {
            return paymentMethodId.equals(subscription.getDefaultPaymentMethod());
        }
        return customerDefault;
    }

    private boolean hasOwnDefault(Subscription subscription) {
        return subscription.getDefaultPaymentMethod() != null || subscription.getDefaultSource() != null;
    }
}
