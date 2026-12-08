package com.jexis.jexis_backend.stripe.application.useCases;

import com.jexis.jexis_backend.common.logging.AsyncLogger;
import com.jexis.jexis_backend.stripe.application.dto.CreateStripeHolderDto;
import com.stripe.StripeClient;
import com.stripe.net.RequestOptions;
import com.stripe.param.issuing.CardholderCreateParams;
import java.time.Instant;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.RETURNS_DEEP_STUBS;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.mockito.ArgumentMatchers.any;

class CreateStripeHolderUseCaseTest {
    @Test
    void createsAnIndividualWithTheirBirthDateAndAcceptanceEvidence() throws Exception {
        StripeClient client = mock(StripeClient.class, RETURNS_DEEP_STUBS);
        var service = client.v1().issuing().cardholders();
        var holder = new com.stripe.model.issuing.Cardholder();
        when(service.create(any(CardholderCreateParams.class), any(RequestOptions.class))).thenReturn(holder);
        var useCase = new CreateStripeHolderUseCase(client, mock(AsyncLogger.class));
        var request = new CreateStripeHolderDto("acct_test", "Jane", "Smith", "jane@example.com", null,
                "Main Street", "San Francisco", "CA", "US", "94111", "Suite 2",
                LocalDate.of(1998, 5, 12), Instant.parse("2026-01-02T03:04:05Z"), "192.0.2.20", "Test browser");

        assertThat(useCase.execute(request)).isSameAs(holder);

        var params = ArgumentCaptor.forClass(CardholderCreateParams.class);
        var options = ArgumentCaptor.forClass(RequestOptions.class);
        verify(service).create(params.capture(), options.capture());
        var individual = params.getValue().getIndividual();
        assertThat(individual.getLastName()).isEqualTo("Smith");
        assertThat(individual.getDob().getDay()).isEqualTo(12L);
        assertThat(individual.getDob().getMonth()).isEqualTo(5L);
        assertThat(individual.getDob().getYear()).isEqualTo(1998L);
        var acceptance = individual.getCardIssuing().getUserTermsAcceptance();
        assertThat(acceptance.getDate()).isEqualTo(request.acceptedAt().getEpochSecond());
        assertThat(acceptance.getIp()).isEqualTo(request.acceptanceIp());
        assertThat(acceptance.getUserAgent()).isEqualTo(request.acceptanceUserAgent());
        assertThat(params.getValue().getBilling().getAddress().getLine2()).isEqualTo("Suite 2");
        assertThat(options.getValue().getStripeAccount()).isEqualTo("acct_test");
    }
}
