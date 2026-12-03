package com.jexis.jexis_backend.subscription.application.useCases;

import com.jexis.jexis_backend.subscription.domain.exceptions.LocalSubscriptionOperationException;
import com.jexis.jexis_backend.account.application.useCases.GetAccountUseCase;
import com.jexis.jexis_backend.account.domain.entities.Account;
import com.jexis.jexis_backend.plan.application.useCases.GetPlanUseCase;
import com.jexis.jexis_backend.plan.application.useCases.GetPlanPriceUseCase;
import com.jexis.jexis_backend.plan.domain.entities.Plan;
import com.jexis.jexis_backend.plan.domain.entities.Price;
import com.jexis.jexis_backend.plan.domain.exceptions.PlanNotPublishedException;
import com.jexis.jexis_backend.plan.domain.exceptions.PlanRequiresContactException;
import com.jexis.jexis_backend.plan.domain.exceptions.PriceNotFoundException;
import com.jexis.jexis_backend.stripe.application.useCases.subscription.CreateStripeCheckoutUseCase;
import com.jexis.jexis_backend.subscription.application.dto.CreateCheckoutDto;
import com.jexis.jexis_backend.subscription.application.dto.CreateCheckoutResult;
import com.jexis.jexis_backend.subscription.domain.entities.Subscription;
import com.jexis.jexis_backend.subscription.domain.enums.SubscriptionOperationType;
import com.jexis.jexis_backend.user.application.useCases.GetOrCreateStripeCustomerUseCase;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.UUID;

@Service
@RequiredArgsConstructor
public class CreateCheckoutUseCase {
    private final CreateStripeCheckoutUseCase createStripeCheckoutUseCase;
    private final GetPlanUseCase getPlanUseCase;
    private final GetPlanPriceUseCase getPlanPriceUseCase;
    private final GetAccountUseCase getAccountUseCase;
    private final GetOrCreateStripeCustomerUseCase getOrCreateStripeCustomerUseCase;
    private final HandleExistingSubscriptionUseCase handleExistingSubscriptionUseCase;
    private final SubscriptionOperationCommands subscriptionOperationCommands;

    public CreateCheckoutResult execute(CreateCheckoutDto dto, UUID userId) {
        Plan plan = getPlanUseCase.execute(dto.getPlanId());
        if (!plan.isPubliclyAvailable()) {
            throw new PlanNotPublishedException();
        }
        if (plan.isEnterprisePlan()) {
            throw new PlanRequiresContactException();
        }
        if (plan.isFreePlan()) {
            throw new LocalSubscriptionOperationException();
        }
        UUID priceId = dto.getPriceId();
        Price price = priceId == null ? plan.getDefaultPrice() : getPlanPriceUseCase.execute(priceId);
        if (priceId != null && (!plan.getId().equals(price.getPlan().getId()) || !price.isActive())) {
            throw new PriceNotFoundException();
        }
        if (price.getStripePriceId() == null) {
            throw new LocalSubscriptionOperationException();
        }
        Account account = getAccountUseCase.execute(dto.getAccountId());

        var preparation = subscriptionOperationCommands.prepare(account.getId(), userId, plan.getId(),
                SubscriptionOperationType.CHECKOUT, null, priceId);
        Subscription existingSubscription = preparation.existingPaidSubscription();

        if (existingSubscription != null) {
            handleExistingSubscriptionUseCase.execute(existingSubscription, plan, price);
            return CreateCheckoutResult.changedSubscription();
        } else {
            var operation = preparation.operation();
            if (operation.getCheckoutUrl() != null) {
                return CreateCheckoutResult.checkoutCreated(operation.getCheckoutUrl());
            }
            String checkoutUrl = createStripeCheckoutUseCase.execute(
                    plan.getId(),
                    price.getStripePriceId(),
                    userId,
                    account.getId(),
                    getOrCreateStripeCustomerUseCase.execute(userId),
                    "subscription-checkout-" + operation.getId()
            );
            subscriptionOperationCommands.completeCheckout(operation.getId(), checkoutUrl);
            return CreateCheckoutResult.checkoutCreated(checkoutUrl);
        }
    }
}
