package com.jexis.jexis_backend.stripe.application.useCases;

import com.stripe.StripeClient;
import com.stripe.model.PaymentMethod;
import com.stripe.model.PaymentMethodCollection;
import com.stripe.param.CustomerPaymentMethodListParams;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class GetStripePaymentMethodsUseCaseTest {
    @Test
    void fetchesCardsAndLinkInTheSameCustomerQuery() throws Exception {
        var client = mock(StripeClient.class, RETURNS_DEEP_STUBS);
        var methods = client.v1().customers().paymentMethods();
        var collection = mock(PaymentMethodCollection.class);
        var link = new PaymentMethod();
        link.setType("link");
        var card = new PaymentMethod();
        card.setType("card");
        when(methods.list(eq("cus_test"), any(CustomerPaymentMethodListParams.class))).thenReturn(collection);
        when(collection.autoPagingIterable()).thenReturn(List.of(link, card));

        assertThat(new GetStripePaymentMethodsUseCase(client).execute("cus_test")).containsExactly(link, card);

        var params = ArgumentCaptor.forClass(CustomerPaymentMethodListParams.class);
        verify(methods).list(eq("cus_test"), params.capture());
        assertThat(params.getValue().getType()).isNull();
    }
}
