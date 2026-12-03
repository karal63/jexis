package com.jexis.jexis_backend.user.application.useCases;

import com.jexis.jexis_backend.stripe.application.useCases.DetachStripePaymentMethodUseCase;
import com.jexis.jexis_backend.stripe.application.useCases.IsStripePaymentMethodInUseUseCase;
import com.jexis.jexis_backend.subscription.infrastructure.PendingSubscriptionOperationRepository;
import com.jexis.jexis_backend.user.domain.exceptions.PaymentMethodInUseException;
import com.jexis.jexis_backend.user.domain.exceptions.PaymentMethodNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
@RequiredArgsConstructor
public class DeletePaymentMethodUseCase {
    private final GetUserUseCase getUserUseCase;
    private final GetPaymentMethodUseCase getPaymentMethodUseCase;
    private final DetachStripePaymentMethodUseCase detachStripePaymentMethodUseCase;
    private final IsStripePaymentMethodInUseUseCase isStripePaymentMethodInUseUseCase;
    private final PendingSubscriptionOperationRepository pendingSubscriptions;

    @Transactional
    public void execute(UUID userId, String paymentMethodId) {
        String stripeCustomerId = getUserUseCase.lockForBilling(userId).getStripeCustomerId();
        if (stripeCustomerId == null) {
            throw new PaymentMethodNotFoundException();
        }

        var paymentMethod = getPaymentMethodUseCase.execute(stripeCustomerId, paymentMethodId);
        if (!stripeCustomerId.equals(paymentMethod.getCustomer())) {
            throw new PaymentMethodNotFoundException();
        }
        if (pendingSubscriptions.existsByUserIdAndPaymentMethodIdAndStripeSubscriptionIdIsNull(userId, paymentMethodId)
                || isStripePaymentMethodInUseUseCase.execute(stripeCustomerId, paymentMethodId)) {
            throw new PaymentMethodInUseException();
        }
        detachStripePaymentMethodUseCase.execute(paymentMethodId);
    }
}
