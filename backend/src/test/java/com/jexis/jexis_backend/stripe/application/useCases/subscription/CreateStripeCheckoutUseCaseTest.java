package com.jexis.jexis_backend.stripe.application.useCases.subscription;

import com.stripe.StripeClient;
import com.stripe.model.checkout.Session;
import com.stripe.net.RequestOptions;
import com.stripe.param.checkout.SessionCreateParams;
import com.stripe.service.CheckoutService;
import com.stripe.service.V1Services;
import com.stripe.service.checkout.SessionService;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class CreateStripeCheckoutUseCaseTest {
    @Test
    void returnsToTheSameAccountAfterEitherCheckoutOutcome() throws Exception {
        var client = mock(StripeClient.class);
        var services = mock(V1Services.class);
        var checkout = mock(CheckoutService.class);
        var sessions = mock(SessionService.class);
        when(client.v1()).thenReturn(services);
        when(services.checkout()).thenReturn(checkout);
        when(checkout.sessions()).thenReturn(sessions);
        var session = new Session();
        session.setUrl("https://checkout.stripe.com/test");
        when(sessions.create(any(SessionCreateParams.class), any(RequestOptions.class))).thenReturn(session);

        var useCase = new CreateStripeCheckoutUseCase(client);
        ReflectionTestUtils.setField(useCase, "origin", "https://app.example.test/");
        UUID accountId = UUID.randomUUID();

        assertThat(useCase.execute(UUID.randomUUID(), "price_test", UUID.randomUUID(), accountId,
                "cus_test", "test-key")).isEqualTo(session.getUrl());

        var params = ArgumentCaptor.forClass(SessionCreateParams.class);
        verify(sessions).create(params.capture(), any(RequestOptions.class));
        String accountPage = "https://app.example.test/app/accounts/" + accountId + "/subscription";
        assertThat(params.getValue().getSuccessUrl()).isEqualTo(accountPage + "?checkout=success");
        assertThat(params.getValue().getCancelUrl()).isEqualTo(accountPage + "?checkout=canceled");
    }
}
