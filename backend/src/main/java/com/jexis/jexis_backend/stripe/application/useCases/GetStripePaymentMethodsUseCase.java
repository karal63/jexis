package com.jexis.jexis_backend.stripe.application.useCases;

import com.stripe.StripeClient;
import com.stripe.exception.StripeException;
import com.stripe.model.PaymentMethod;
import com.stripe.param.CustomerPaymentMethodListParams;
import java.util.List;
import java.util.stream.StreamSupport;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class GetStripePaymentMethodsUseCase {
    private final StripeClient client;

    public List<PaymentMethod> execute(String customerId) {
        try {
            var params = CustomerPaymentMethodListParams.builder()
                    .setLimit(100L)
                    .build();
            var methods = client.v1().customers().paymentMethods().list(customerId, params);
            return StreamSupport.stream(methods.autoPagingIterable().spliterator(), false).toList();
        } catch (StripeException e) {
            throw new RuntimeException("Failed to retrieve payment methods", e);
        }
    }
}
