package com.jexis.jexis_backend.stripe.application.useCases;

import com.stripe.StripeClient;
import com.stripe.model.billingportal.Session;
import com.stripe.param.billingportal.SessionCreateParams;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class CreateStripeCustomerPortalSessionUseCaseTest {
    @Test
    void opensOnlyThePaymentMethodFlowAndReturnsToBilling() throws Exception {
        var client = mock(StripeClient.class, RETURNS_DEEP_STUBS);
        var portal = client.v1().billingPortal().sessions();
        var session = new Session();
        session.setUrl("https://billing.stripe.com/p/session");
        when(portal.create(any(SessionCreateParams.class))).thenReturn(session);
        var setup = new CreateStripeCustomerPortalSessionUseCase(client);
        ReflectionTestUtils.setField(setup, "origin", "https://jexis.example/");

        assertThat(setup.execute("cus_payer")).isEqualTo(session.getUrl());

        var captor = ArgumentCaptor.forClass(SessionCreateParams.class);
        verify(portal).create(captor.capture());
        var params = captor.getValue();
        assertThat(params.getCustomer()).isEqualTo("cus_payer");
        assertThat(params.getFlowData().getType()).isEqualTo(SessionCreateParams.FlowData.Type.PAYMENT_METHOD_UPDATE);
        assertThat(params.getReturnUrl()).isEqualTo("https://jexis.example/app/settings?tab=billing");
        assertThat(params.getFlowData().getAfterCompletion().getRedirect().getReturnUrl())
                .isEqualTo(params.getReturnUrl());
    }
}
