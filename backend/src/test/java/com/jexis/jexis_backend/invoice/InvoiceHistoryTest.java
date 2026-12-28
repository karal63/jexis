package com.jexis.jexis_backend.invoice;

import com.jexis.jexis_backend.common.web.error.GlobalExceptionHandler;
import com.jexis.jexis_backend.invoice.application.dto.InvoiceResponseDto;
import com.jexis.jexis_backend.invoice.application.useCases.*;
import com.jexis.jexis_backend.invoice.domain.entities.Invoice;
import com.jexis.jexis_backend.invoice.domain.enums.InvoiceStatus;
import com.jexis.jexis_backend.invoice.domain.exceptions.InvoiceNotOpenException;
import com.jexis.jexis_backend.invoice.infrastructure.InvoiceRepository;
import com.jexis.jexis_backend.invoice.presentation.InvoiceController;
import com.jexis.jexis_backend.stripe.application.useCases.invoice.PayStripeInvoiceUseCase;
import com.jexis.jexis_backend.stripe.application.useCases.subscription.GetStripeSubscriptionUseCase;
import com.jexis.jexis_backend.subscription.application.useCases.SyncSubscriptionUseCase;
import com.jexis.jexis_backend.subscription.domain.entities.Subscription;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class InvoiceHistoryTest {
    private final InvoiceRepository invoices = mock(InvoiceRepository.class);
    private final InvoiceController controller = new InvoiceController(new GetAllInvoicesUseCase(invoices),
            new GetSubscriptionInvoicesUseCase(invoices), mock(PayInvoiceUseCase.class));

    @Test
    void returnsFlatSummariesAndOneBasedPages() throws Exception {
        var accountId = UUID.randomUUID();
        var page = PageRequest.of(1, 20, Sort.by(Sort.Direction.DESC, "createdAt", "id"));
        var start = LocalDateTime.of(2026, 12, 1, 0, 0);
        var invoice = new InvoiceResponseDto(UUID.randomUUID(), UUID.randomUUID(), "TEST-001", start,
                4900L, 4900L, 0L, "usd", InvoiceStatus.PAID, "private_pdf", "private_url");
        var result = new PageImpl<>(List.of(invoice), page, 21);
        when(invoices.findForAccount(accountId, InvoiceStatus.PAID, start, start.plusDays(1), page)).thenReturn(result);
        when(invoices.listAll(page)).thenReturn(result);
        var mvc = MockMvcBuilders.standaloneSetup(controller).build();
        mvc.perform(get("/accounts/{id}/invoices", accountId).param("status", "PAID")
                        .param("from", "2026-12-01").param("to", "2026-12-01").param("page", "2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].invoicePdf").value("private_pdf"))
                .andExpect(jsonPath("$.items[0].invoiceNumber").value("TEST-001"))
                .andExpect(jsonPath("$.items[0].subscription").doesNotExist())
                .andExpect(jsonPath("$.items[0].stripeInvoiceId").doesNotExist())
                .andExpect(jsonPath("$.items[0].createdAt").isString())
                .andExpect(jsonPath("$.totalItems").value(21))
                .andExpect(jsonPath("$.totalPages").value(2))
                .andExpect(jsonPath("$.page").value(2));
        mvc.perform(get("/admin/invoices").param("page", "2"))
                .andExpect(jsonPath("$.items[0].invoicePdf").doesNotExist())
                .andExpect(jsonPath("$.items[0].hostedInvoiceUrl").doesNotExist())
                .andExpect(jsonPath("$.page").value(2))
                .andExpect(jsonPath("$.totalItems").value(21))
                .andExpect(jsonPath("$.total").value(21));
    }

    @Test
    void rejectsInvalidFiltersAndPagination() throws Exception {
        var mvc = MockMvcBuilders.standaloneSetup(controller).setControllerAdvice(new GlobalExceptionHandler()).build();
        for (String query : List.of("page=0", "pageSize=101", "status=INVALID", "from=2026-02-31",
                "from=2026-01-03&to=2026-01-01")) {
            mvc.perform(get("/accounts/{id}/invoices?" + query, UUID.randomUUID()))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("INVALID_REQUEST_PARAMETER"));
        }
        verifyNoInteractions(invoices);
    }

    @Test
    void usesStripeAmountsAndCreationTimeAndDoesNotReopenPaidInvoices() {
        var fetch = mock(GetStripeSubscriptionUseCase.class);
        var sync = mock(SyncSubscriptionUseCase.class);
        var stripeSub = new com.stripe.model.Subscription();
        var sub = new Subscription();
        when(fetch.execute("sub_test")).thenReturn(stripeSub);
        when(sync.execute(stripeSub)).thenReturn(sub);
        var input = mock(com.stripe.model.Invoice.class, RETURNS_DEEP_STUBS);
        when(input.getParent().getSubscriptionDetails().getSubscription()).thenReturn("sub_test");
        when(input.getId()).thenReturn("in_test");
        when(input.getNumber()).thenReturn("TEST-123");
        when(input.getCreated()).thenReturn(86400L);
        when(input.getAmountDue()).thenReturn(900L);
        when(input.getAmountPaid()).thenReturn(100L, 900L);
        when(input.getAmountRemaining()).thenReturn(800L, 0L);
        when(input.getCurrency()).thenReturn("usd");
        when(input.getStatus()).thenReturn("open", "paid", "open");
        var handler = new SyncInvoiceUseCase(invoices, sync, fetch);
        handler.execute(input, java.time.Instant.EPOCH);
        var stored = ArgumentCaptor.forClass(Invoice.class);
        verify(invoices).save(stored.capture());
        var row = stored.getValue();
        assertThat(row.getPaymentFailedAt()).isEqualTo(java.time.Instant.EPOCH);
        assertThat(row.getCreatedAt()).isEqualTo(LocalDateTime.of(1970, 1, 2, 0, 0));
        assertThat(row.getInvoiceNumber()).isEqualTo("TEST-123");
        assertThat(row.getAmountPaid()).isEqualTo(100L);
        assertThat(row.getAmountDue()).isEqualTo(900L);
        assertThat(row.getAmountRemaining()).isEqualTo(800L);
        when(invoices.findByStripeInvoiceId("in_test")).thenReturn(Optional.of(row));
        when(input.getStatusTransitions().getPaidAt()).thenReturn(172800L);
        handler.execute(input);
        handler.execute(input);
        assertThat(row.getFirstPaymentFailure()).isEqualTo(java.time.Instant.EPOCH);
        assertThat(row.getPaidAt()).isEqualTo(java.time.Instant.ofEpochSecond(172800));
        assertThat(row.getStatus()).isEqualTo(InvoiceStatus.PAID);
        assertThat(row.getAmountRemaining()).isZero();
        assertThat(row.getPaymentFailedAt()).isNull();
        verify(invoices, times(2)).save(row);
    }

    @Test
    void stalePaymentRequestNeverSubmitsPaidInvoice() {
        var stripe = mock(PayStripeInvoiceUseCase.class);
        var id = UUID.randomUUID();
        var paid = new Invoice();
        paid.setStatus(InvoiceStatus.PAID);
        when(invoices.findById(id)).thenReturn(Optional.of(paid));
        var pay = new PayInvoiceUseCase(stripe, new GetInvoiceUseCase(invoices));
        assertThatThrownBy(() -> pay.execute(id)).isInstanceOf(InvoiceNotOpenException.class);
        verifyNoInteractions(stripe);
    }
}
