package com.jexis.jexis_backend.invoice.infrastructure;

import com.jexis.jexis_backend.invoice.application.dto.InvoiceResponseDto;
import com.jexis.jexis_backend.invoice.domain.entities.Invoice;
import com.jexis.jexis_backend.invoice.domain.enums.InvoiceStatus;
import java.time.LocalDateTime;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface InvoiceRepository extends JpaRepository<Invoice, UUID> {
    String SUMMARY = """
            select new com.jexis.jexis_backend.invoice.application.dto.InvoiceResponseDto(
                i.id, i.subscription.id, i.invoiceNumber, i.createdAt, i.amountDue, i.amountPaid,
                i.amountRemaining, i.currency, i.status, i.invoicePdf, i.hostedInvoiceUrl)
            from Invoice i
            """;

    @Query(SUMMARY + "where i.subscription.account.id = :accountId and (:recordId is null or i.id = :recordId)")
    Page<InvoiceResponseDto> findForAdmin(UUID accountId, UUID recordId, Pageable pageable);

    @Query(SUMMARY)
    Page<InvoiceResponseDto> listAll(Pageable pageable);

    @Query(SUMMARY + "where i.subscription.id = :subscriptionId")
    Page<InvoiceResponseDto> findBySubscriptionId(UUID subscriptionId, Pageable pageable);

    @Query(SUMMARY + """
            where i.subscription.account.id = :accountId
              and (:status is null or i.status = :status)
              and (cast(:startAt as LocalDateTime) is null or i.createdAt >= :startAt)
              and (cast(:endAt as LocalDateTime) is null or i.createdAt < :endAt)
            """)
    Page<InvoiceResponseDto> findForAccount(UUID accountId, InvoiceStatus status,
            LocalDateTime startAt, LocalDateTime endAt, Pageable pageable);

    Optional<Invoice> findFirstBySubscriptionIdAndStatusOrderByCreatedAtDescIdDesc(
            UUID subscriptionId, InvoiceStatus status);

    Optional<Invoice> findByStripeInvoiceId(String stripeInvoiceId);
}
