package com.jexis.jexis_backend.invoice.application.useCases;

import com.jexis.jexis_backend.invoice.domain.entities.Invoice;
import com.jexis.jexis_backend.invoice.domain.enums.InvoiceStatus;
import com.jexis.jexis_backend.invoice.infrastructure.InvoiceRepository;
import com.jexis.jexis_backend.stripe.application.useCases.subscription.GetStripeSubscriptionUseCase;
import com.jexis.jexis_backend.subscription.application.useCases.SyncSubscriptionUseCase;
import com.jexis.jexis_backend.subscription.domain.entities.Subscription;
import jakarta.transaction.Transactional;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class SyncInvoiceUseCase {

    private final InvoiceRepository invoiceRepository;
    private final SyncSubscriptionUseCase syncSubscriptionUseCase;
    private final GetStripeSubscriptionUseCase getStripeSubscriptionUseCase;

    @Transactional
    public void execute(com.stripe.model.Invoice stripeInvoice) {
        execute(stripeInvoice, null);
    }

    @Transactional
    public void execute(com.stripe.model.Invoice stripeInvoice, java.time.Instant failureTime) {
        var parent = stripeInvoice.getParent();
        var details = parent == null ? null : parent.getSubscriptionDetails();
        String subscriptionId = details == null ? null : details.getSubscription();
        if (subscriptionId == null && stripeInvoice.getLines() != null) {
            for (var line : stripeInvoice.getLines().getData()) {
                var item = line.getParent() == null ? null : line.getParent().getSubscriptionItemDetails();
                if (item != null && item.getSubscription() != null) {
                    subscriptionId = item.getSubscription();
                    break;
                }
            }
        }
        if (subscriptionId == null) return;

        com.stripe.model.Subscription stripeSubscription = getStripeSubscriptionUseCase.execute(subscriptionId);

        Subscription subscription = syncSubscriptionUseCase.execute(stripeSubscription);

        // Subscription sync takes the account lock. Read after it to serialize duplicate deliveries.
        Invoice invoice = invoiceRepository.findByStripeInvoiceId(stripeInvoice.getId()).orElseGet(Invoice::new);
        InvoiceStatus status = mapInvoiceStatus(stripeInvoice.getStatus());
        // A delayed failure webhook must not reopen an invoice or erase a successful payment.
        if (failureTime != null && (invoice.getFirstPaymentFailure() == null
                || failureTime.isBefore(invoice.getFirstPaymentFailure()))) {
            invoice.setFirstPaymentFailure(failureTime);
        }
        if (invoice.getStatus() == InvoiceStatus.PAID && status == InvoiceStatus.OPEN) return;

        if (invoice.getId() == null && stripeInvoice.getCreated() != null) {
            invoice.setCreatedAt(LocalDateTime.ofEpochSecond(stripeInvoice.getCreated(), 0, ZoneOffset.UTC));
        }
        invoice.setSubscription(subscription);
        invoice.setInvoiceNumber(stripeInvoice.getNumber());
        invoice.setAmountDue(stripeInvoice.getAmountDue());
        invoice.setAmountRemaining(stripeInvoice.getAmountRemaining());
        invoice.setStripeInvoiceId(stripeInvoice.getId());
        invoice.setAmountPaid(stripeInvoice.getAmountPaid());
        invoice.setCurrency(stripeInvoice.getCurrency());
        invoice.setStatus(status);
        if (status == InvoiceStatus.PAID) {
            var transitions = stripeInvoice.getStatusTransitions();
            if (transitions != null && transitions.getPaidAt() != null)
                invoice.setPaidAt(java.time.Instant.ofEpochSecond(transitions.getPaidAt()));
            invoice.setPaymentFailedAt(null);
        } else if (failureTime != null && (invoice.getPaymentFailedAt() == null
                || failureTime.isBefore(invoice.getPaymentFailedAt()))) invoice.setPaymentFailedAt(failureTime);
        invoice.setInvoicePdf(stripeInvoice.getInvoicePdf());
        invoice.setHostedInvoiceUrl(stripeInvoice.getHostedInvoiceUrl());

        invoiceRepository.save(invoice);
    }

    private InvoiceStatus mapInvoiceStatus(String status) {
        return switch (status.toLowerCase()) {
            case "open" -> InvoiceStatus.OPEN;
            case "paid" -> InvoiceStatus.PAID;
            default -> throw new IllegalArgumentException("Unknown invoice status: " + status);
        };
    }
}
