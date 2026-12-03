package com.jexis.jexis_backend.user.application.useCases;

import com.jexis.jexis_backend.stripe.application.useCases.GetStripePaymentMethodsUseCase;
import com.jexis.jexis_backend.user.domain.entities.User;
import com.stripe.model.PaymentMethod;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

class GetPaymentMethodsUseCaseTest {
    @Test
    void returnsEveryMethodAttachedToTheStripeCustomer() {
        var getUser = mock(GetUserUseCase.class);
        var getStripeMethods = mock(GetStripePaymentMethodsUseCase.class);
        var user = new User();
        var userId = UUID.randomUUID();
        user.setStripeCustomerId("cus_test");
        var stripeMethods = List.of("card", "amazon_pay", "link", "sepa_debit", "future_wallet").stream()
                .map(type -> {
                    var method = new PaymentMethod();
                    method.setType(type);
                    return method;
                })
                .toList();
        when(getUser.execute(userId)).thenReturn(user);
        when(getStripeMethods.execute("cus_test")).thenReturn(stripeMethods);

        assertThat(new GetPaymentMethodsUseCase(getUser, getStripeMethods).execute(userId))
                .containsExactlyElementsOf(stripeMethods);
    }
}
