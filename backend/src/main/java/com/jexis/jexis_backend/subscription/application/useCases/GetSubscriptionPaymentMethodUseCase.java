package com.jexis.jexis_backend.subscription.application.useCases;

import com.jexis.jexis_backend.common.dtoHelpers.DtoHelper;
import com.jexis.jexis_backend.stripe.application.useCases.subscription.GetStripeSubscriptionUseCase;
import com.jexis.jexis_backend.subscription.domain.entities.Subscription;
import com.jexis.jexis_backend.user.application.dto.PaymentMethodResponseDto;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class GetSubscriptionPaymentMethodUseCase {
    private final GetStripeSubscriptionUseCase getStripeSubscriptionUseCase;
    private final DtoHelper dtoHelper;

    public PaymentMethodResponseDto execute(Subscription subscription) {
        if (subscription.getStripeSubscriptionId() == null) {
            return null;
        }
        var stripeSubscription = getStripeSubscriptionUseCase.withPaymentMethod(subscription.getStripeSubscriptionId());
        var method = stripeSubscription.getDefaultPaymentMethodObject();
        if (stripeSubscription.getDefaultPaymentMethod() == null && stripeSubscription.getDefaultSource() == null) {
            var customer = stripeSubscription.getCustomerObject();
            var invoiceSettings = customer == null ? null : customer.getInvoiceSettings();
            method = invoiceSettings == null ? null : invoiceSettings.getDefaultPaymentMethodObject();
        }
        return method == null ? null : dtoHelper.toPaymentMethodDto(method);
    }
}
