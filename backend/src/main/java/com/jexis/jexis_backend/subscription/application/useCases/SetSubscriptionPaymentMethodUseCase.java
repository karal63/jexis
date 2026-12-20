package com.jexis.jexis_backend.subscription.application.useCases;

import com.jexis.jexis_backend.audit.application.SubscriptionAudit;

import com.jexis.jexis_backend.subscription.domain.exceptions.LocalSubscriptionOperationException;
import com.jexis.jexis_backend.subscription.domain.exceptions.SubscriptionPaymentMethodNotEligibleException;
import com.jexis.jexis_backend.stripe.application.useCases.subscription.GetStripeSubscriptionUseCase;
import com.jexis.jexis_backend.stripe.application.useCases.subscription.SetStripeSubscriptionPaymentMethodUseCase;
import com.jexis.jexis_backend.subscription.application.dto.SetSubscriptionPaymentMethodDto;
import com.jexis.jexis_backend.subscription.domain.entities.Subscription;
import com.jexis.jexis_backend.subscription.domain.exceptions.ForbiddenException;
import com.jexis.jexis_backend.subscription.infrastructure.SubscriptionRepository;
import com.jexis.jexis_backend.user.application.useCases.GetPaymentMethodUseCase;
import com.jexis.jexis_backend.user.application.useCases.GetUserUseCase;
import com.jexis.jexis_backend.user.domain.exceptions.PaymentMethodNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
@RequiredArgsConstructor
public class SetSubscriptionPaymentMethodUseCase {
    private final SubscriptionAudit audit;
    private final SetStripeSubscriptionPaymentMethodUseCase setStripeSubscriptionPaymentMethodUseCase;
    private final GetSubscriptionUseCase getSubscriptionUseCase;
    private final GetStripeSubscriptionUseCase getStripeSubscriptionUseCase;
    private final GetPaymentMethodUseCase getPaymentMethodUseCase;
    private final GetUserUseCase getUserUseCase;
    private final SubscriptionRepository subscriptionRepository;

    @Transactional
    public void execute(UUID subscriptionId, SetSubscriptionPaymentMethodDto dto, UUID userId) {
        Subscription subscription = getSubscriptionUseCase.execute(subscriptionId);
        if (subscription.getStripeSubscriptionId() == null) {
            throw new LocalSubscriptionOperationException();
        }
        if (subscription.getUser() == null || !userId.equals(subscription.getUser().getId())) {
            throw new ForbiddenException();
        }
        String customerId = getUserUseCase.lockForBilling(userId).getStripeCustomerId();
        var stripeSubscription = getStripeSubscriptionUseCase.execute(subscription.getStripeSubscriptionId());
        if (customerId == null || !customerId.equals(stripeSubscription.getCustomer())) {
            throw new ForbiddenException();
        }

        var paymentMethod = getPaymentMethodUseCase.execute(customerId, dto.paymentMethodId());
        if (paymentMethod == null || !customerId.equals(paymentMethod.getCustomer())) {
            throw new PaymentMethodNotFoundException();
        }
        var settings = stripeSubscription.getPaymentSettings();
        var allowedTypes = settings == null ? null : settings.getPaymentMethodTypes();
        if (!GetPaymentMethodUseCase.isSupportedForSubscription(paymentMethod)
                || (allowedTypes != null && !allowedTypes.isEmpty() && !allowedTypes.contains(paymentMethod.getType()))) {
            throw new SubscriptionPaymentMethodNotEligibleException();
        }
        setStripeSubscriptionPaymentMethodUseCase.execute(subscription.getStripeSubscriptionId(), paymentMethod.getId());
        audit.paymentMethod(subscription, paymentMethod.getId());
        subscriptionRepository.updateStripePaymentMethodId(subscriptionId, paymentMethod.getId());
    }
}
