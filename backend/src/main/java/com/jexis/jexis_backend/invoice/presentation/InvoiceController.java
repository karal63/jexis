package com.jexis.jexis_backend.invoice.presentation;

import com.jexis.jexis_backend.invoice.application.dto.InvoicePageAdminResponseDto;
import com.jexis.jexis_backend.invoice.application.dto.InvoicePageResponseDto;
import com.jexis.jexis_backend.invoice.application.dto.InvoiceResponseDto;
import com.jexis.jexis_backend.invoice.application.useCases.GetAllInvoicesUseCase;
import com.jexis.jexis_backend.invoice.application.useCases.GetSubscriptionInvoicesUseCase;
import com.jexis.jexis_backend.invoice.application.useCases.PayInvoiceUseCase;
import com.jexis.jexis_backend.invoice.domain.enums.InvoiceStatus;
import java.time.LocalDate;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequiredArgsConstructor
public class InvoiceController {
    private final GetAllInvoicesUseCase getAllInvoicesUseCase;
    private final GetSubscriptionInvoicesUseCase getSubscriptionInvoicesUseCase;
    private final PayInvoiceUseCase payInvoiceUseCase;

    @GetMapping("/admin/invoices")
    @PreAuthorize("@userAuthorization.isAdmin(authentication.principal.roles())")
    public InvoicePageAdminResponseDto list(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int pageSize) {
        return mapToPageAdminResponse(getAllInvoicesUseCase.execute(page, pageSize));
    }

    @GetMapping("/accounts/{accountId}/invoices")
    @PreAuthorize("@accountAuthorization.isOwner(authentication.principal.id(), #accountId)")
    public InvoicePageResponseDto listByAccount(
            @PathVariable UUID accountId,
            @RequestParam(required = false) InvoiceStatus status,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int pageSize) {
        return mapToPageResponse(getSubscriptionInvoicesUseCase.forAccount(accountId, status, from, to, page, pageSize));
    }

    @GetMapping("/invoices/subscription/{subscriptionId}")
    @PreAuthorize("@subscriptionAuthorization.isOwner(authentication.principal.id(), #subscriptionId)")
    public InvoicePageResponseDto listBySubscription(
            @PathVariable UUID subscriptionId,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int pageSize) {
        return mapToPageResponse(getSubscriptionInvoicesUseCase.execute(subscriptionId, page, pageSize));
    }

    @PostMapping("/invoices/pay/{invoiceId}")
    @PreAuthorize("@invoiceAuthorization.canPay(authentication.principal.id(), #invoiceId)")
    public void payInvoice(@PathVariable UUID invoiceId) {
        payInvoiceUseCase.execute(invoiceId);
    }

    private InvoicePageResponseDto mapToPageResponse(Page<InvoiceResponseDto> invoicesPage) {
        return new InvoicePageResponseDto(
                invoicesPage.getContent(),
                invoicesPage.getNumber() + 1,
                invoicesPage.getSize(),
                invoicesPage.getTotalElements(),
                invoicesPage.getTotalPages()
        );
    }

    private InvoicePageAdminResponseDto mapToPageAdminResponse(Page<InvoiceResponseDto> invoicesPage) {
        return new InvoicePageAdminResponseDto(
                invoicesPage.getContent(),
                invoicesPage.getNumber() + 1,
                invoicesPage.getSize(),
                invoicesPage.getTotalElements(),
                invoicesPage.getTotalPages()
        );
    }
}
