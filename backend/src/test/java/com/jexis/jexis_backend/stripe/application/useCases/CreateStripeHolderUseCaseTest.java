package com.jexis.jexis_backend.stripe.application.useCases;

import com.jexis.jexis_backend.common.logging.AsyncLogger;
import com.jexis.jexis_backend.stripe.application.dto.CreateStripeHolderDto;
import com.stripe.StripeClient;
import com.stripe.net.RequestOptions;
import com.stripe.param.issuing.CardholderCreateParams;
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
    void createsAnIndividualWithoutAttestingToTermsOnTheirBehalf() throws Exception {
        StripeClient client = mock(StripeClient.class, RETURNS_DEEP_STUBS);
        var service = client.v1().issuing().cardholders();
        var holder = new com.stripe.model.issuing.Cardholder();
        when(service.create(any(CardholderCreateParams.class), any(RequestOptions.class))).thenReturn(holder);
        var useCase = new CreateStripeHolderUseCase(client, mock(AsyncLogger.class));
        var request = new CreateStripeHolderDto("acct_test", "Jane", "Smith", "jane@example.com", null,
                "Main Street", "San Francisco", "CA", "US", "94111", "Suite 2");

        assertThat(useCase.execute(request)).isSameAs(holder);

        var params = ArgumentCaptor.forClass(CardholderCreateParams.class);
        var options = ArgumentCaptor.forClass(RequestOptions.class);
        verify(service).create(params.capture(), options.capture());
        assertThat(params.getValue().getIndividual().getLastName()).isEqualTo("Smith");
        assertThat(params.getValue().getIndividual().getCardIssuing()).isNull();
        assertThat(params.getValue().getBilling().getAddress().getLine2()).isEqualTo("Suite 2");
        assertThat(options.getValue().getStripeAccount()).isEqualTo("acct_test");
    }
}
