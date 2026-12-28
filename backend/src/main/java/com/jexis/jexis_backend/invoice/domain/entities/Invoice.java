package com.jexis.jexis_backend.invoice.domain.entities;

import com.jexis.jexis_backend.invoice.domain.enums.InvoiceStatus;
import com.jexis.jexis_backend.subscription.domain.entities.Subscription;
import jakarta.persistence.*;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "invoices")
@Getter
@Setter
@NoArgsConstructor
public class Invoice {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne
    @JoinColumn(name = "subscription_id", nullable = false)
    private Subscription subscription;

    @Column(nullable = false, unique = true)
    private String stripeInvoiceId;

    @Column(nullable = false)
    private Long amountPaid;

    private java.time.Instant paymentFailedAt;
    private java.time.Instant firstPaymentFailure;
    private java.time.Instant paidAt;
    private String invoiceNumber;
    private Long amountDue;
    private Long amountRemaining;

    @Column(nullable = false)
    private String currency;

    @Column(nullable = false)
    @Enumerated(EnumType.STRING)
    private InvoiceStatus status;

    @Column(columnDefinition = "text")
    private String invoicePdf;

    @Column(columnDefinition = "text")
    private String hostedInvoiceUrl;

    @Column(nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @PrePersist
    private void defaultCreatedAt() {
        if (createdAt == null) createdAt = LocalDateTime.now(ZoneOffset.UTC);
    }

    public Invoice(Subscription subscription, String stripeInvoiceId, Long amountPaid, String currency, InvoiceStatus status, String invoicePdf, String hostedInvoiceUrl) {
        this.subscription = subscription;
        this.stripeInvoiceId = stripeInvoiceId;
        this.amountPaid = amountPaid;
        this.currency = currency;
        this.status = status;
        this.invoicePdf = invoicePdf;
        this.hostedInvoiceUrl = hostedInvoiceUrl;
    }
}
