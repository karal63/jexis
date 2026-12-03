package com.jexis.jexis_backend.subscription.application.useCases;

import com.jexis.jexis_backend.account.application.useCases.GetAccountUseCase;
import com.jexis.jexis_backend.account.domain.entities.Account;
import com.jexis.jexis_backend.plan.application.useCases.GetPlanUseCase;
import com.jexis.jexis_backend.plan.application.useCases.GetPlanPriceUseCase;
import com.jexis.jexis_backend.plan.domain.entities.Plan;
import com.jexis.jexis_backend.plan.domain.entities.Price;
import com.jexis.jexis_backend.plan.domain.enums.PlanStatus;
import com.jexis.jexis_backend.plan.domain.exceptions.PlanRequiresContactException;
import com.jexis.jexis_backend.plan.domain.exceptions.PriceNotFoundException;
import com.jexis.jexis_backend.stripe.application.useCases.CreateStripeCustomerUseCase;
import com.jexis.jexis_backend.stripe.application.useCases.subscription.CreateStripeCheckoutUseCase;
import com.jexis.jexis_backend.subscription.application.dto.CreateCheckoutDto;
import com.jexis.jexis_backend.subscription.domain.entities.PendingSubscriptionOperation;
import com.jexis.jexis_backend.user.application.useCases.GetUserUseCase;
import com.jexis.jexis_backend.user.domain.entities.User;
import com.jexis.jexis_backend.user.infrastructure.UserRepository;
import java.util.UUID;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class CreateCheckoutUseCaseTest {
    @Test
    void enterpriseRequiresContactBeforeStartingCheckout() {
        var stripeCheckout = mock(CreateStripeCheckoutUseCase.class);
        var getPlan = mock(GetPlanUseCase.class);
        var getAccount = mock(GetAccountUseCase.class);
        var commands = mock(SubscriptionOperationCommands.class);
        var useCase = new CreateCheckoutUseCase(stripeCheckout, getPlan, mock(GetPlanPriceUseCase.class), getAccount,
                mock(CreateStripeCustomerUseCase.class), mock(GetUserUseCase.class), mock(UserRepository.class),
                mock(HandleExistingSubscriptionUseCase.class), commands);
        var plan = new Plan(null, "Enterprise", "enterprise", null, true, PlanStatus.PUBLISHED);
        var dto = new CreateCheckoutDto();
        dto.setPlanId(UUID.randomUUID());
        dto.setAccountId(UUID.randomUUID());
        when(getPlan.execute(dto.getPlanId())).thenReturn(plan);

        assertThatThrownBy(() -> useCase.execute(dto, UUID.randomUUID()))
                .isInstanceOf(PlanRequiresContactException.class);
        verifyNoInteractions(stripeCheckout, getAccount, commands);
    }

    @Test
    void createsReusableCheckoutAtTheSelectedYearlyPrice() {
        CreateStripeCheckoutUseCase stripeCheckout = mock(CreateStripeCheckoutUseCase.class);
        GetPlanUseCase getPlan = mock(GetPlanUseCase.class);
        GetPlanPriceUseCase getPrice = mock(GetPlanPriceUseCase.class);
        GetAccountUseCase getAccount = mock(GetAccountUseCase.class);
        CreateStripeCustomerUseCase createCustomer = mock(CreateStripeCustomerUseCase.class);
        GetUserUseCase getUser = mock(GetUserUseCase.class);
        UserRepository users = mock(UserRepository.class);
        HandleExistingSubscriptionUseCase handleExisting = mock(HandleExistingSubscriptionUseCase.class);
        SubscriptionOperationCommands commands = mock(SubscriptionOperationCommands.class);
        CreateCheckoutUseCase useCase = new CreateCheckoutUseCase(stripeCheckout, getPlan, getPrice, getAccount,
                createCustomer, getUser, users, handleExisting, commands);

        UUID userId = UUID.randomUUID();
        Account account = new Account();
        account.setId(UUID.randomUUID());
        Plan plan = new Plan();
        plan.setId(UUID.randomUUID());
        plan.setStatus(PlanStatus.PUBLISHED);
        Price price = new Price();
        price.setStripePriceId("price_test");
        plan.setDefaultPrice(price);
        Price yearlyPrice = new Price(plan, "price_yearly", "usd", 12000L, "year", 1, true);
        yearlyPrice.setId(UUID.randomUUID());
        User user = new User();
        user.setStripeCustomerId("cus_test");
        CreateCheckoutDto dto = new CreateCheckoutDto();
        dto.setAccountId(account.getId());
        dto.setPlanId(plan.getId());
        dto.setPriceId(yearlyPrice.getId());

        when(getPlan.execute(plan.getId())).thenReturn(plan);
        when(getPrice.execute(yearlyPrice.getId())).thenReturn(yearlyPrice);
        when(getAccount.execute(account.getId())).thenReturn(account);
        PendingSubscriptionOperation operation = new PendingSubscriptionOperation();
        operation.setId(UUID.randomUUID());
        when(commands.prepare(account.getId(), userId, plan.getId(),
                com.jexis.jexis_backend.subscription.domain.enums.SubscriptionOperationType.CHECKOUT, null, yearlyPrice.getId()))
                .thenReturn(new SubscriptionOperationCommands.Preparation(null, operation));
        when(getUser.execute(userId)).thenReturn(user);
        when(stripeCheckout.execute(plan.getId(), "price_yearly", userId, account.getId(), "cus_test",
                "subscription-checkout-" + operation.getId()))
                .thenReturn("https://checkout.stripe.com/test");

        var result = useCase.execute(dto, userId);

        assertThat(result.directSubscriptionChange()).isFalse();
        assertThat(result.checkoutUrl()).isEqualTo("https://checkout.stripe.com/test");
        verify(commands).completeCheckout(operation.getId(), "https://checkout.stripe.com/test");
        verifyNoInteractions(handleExisting, createCustomer, users);
    }

    @Test
    void reusesCompletedCheckoutWithoutCallingStripe() {
        CreateStripeCheckoutUseCase stripeCheckout = mock(CreateStripeCheckoutUseCase.class);
        GetPlanUseCase getPlan = mock(GetPlanUseCase.class);
        GetAccountUseCase getAccount = mock(GetAccountUseCase.class);
        SubscriptionOperationCommands commands = mock(SubscriptionOperationCommands.class);
        CreateCheckoutUseCase useCase = new CreateCheckoutUseCase(stripeCheckout, getPlan, mock(GetPlanPriceUseCase.class), getAccount,
                mock(CreateStripeCustomerUseCase.class), mock(GetUserUseCase.class), mock(UserRepository.class),
                mock(HandleExistingSubscriptionUseCase.class), commands);
        UUID userId = UUID.randomUUID();
        Account account = new Account(); account.setId(UUID.randomUUID());
        Plan plan = new Plan(); plan.setId(UUID.randomUUID()); plan.setStatus(PlanStatus.PUBLISHED);
        Price price = new Price(); price.setStripePriceId("price_test"); plan.setDefaultPrice(price);
        CreateCheckoutDto dto = new CreateCheckoutDto();
        dto.setAccountId(account.getId()); dto.setPlanId(plan.getId());
        PendingSubscriptionOperation operation = new PendingSubscriptionOperation();
        operation.setCheckoutUrl("https://checkout.stripe.com/reused");
        when(getPlan.execute(plan.getId())).thenReturn(plan);
        when(getAccount.execute(account.getId())).thenReturn(account);
        when(commands.prepare(account.getId(), userId, plan.getId(),
                com.jexis.jexis_backend.subscription.domain.enums.SubscriptionOperationType.CHECKOUT, null, null))
                .thenReturn(new SubscriptionOperationCommands.Preparation(null, operation));

        assertThat(useCase.execute(dto, userId).checkoutUrl())
                .isEqualTo("https://checkout.stripe.com/reused");
        verifyNoInteractions(stripeCheckout);
    }

    @Test
    void rejectsPricesThatBelongToAnotherPlanOrAreInactive() {
        var stripeCheckout = mock(CreateStripeCheckoutUseCase.class);
        var getPlan = mock(GetPlanUseCase.class);
        var getPrice = mock(GetPlanPriceUseCase.class);
        var getAccount = mock(GetAccountUseCase.class);
        var commands = mock(SubscriptionOperationCommands.class);
        var useCase = new CreateCheckoutUseCase(stripeCheckout, getPlan, getPrice, getAccount,
                mock(CreateStripeCustomerUseCase.class), mock(GetUserUseCase.class), mock(UserRepository.class),
                mock(HandleExistingSubscriptionUseCase.class), commands);
        var plan = new Plan(null, "Growth", "growth", null, true, PlanStatus.PUBLISHED);
        plan.setId(UUID.randomUUID());
        plan.setDefaultPrice(new Price(plan, "price_default", "usd", 1000L, "month", 1, true));
        var otherPlan = new Plan();
        otherPlan.setId(UUID.randomUUID());
        var price = new Price(otherPlan, "price_yearly", "usd", 12000L, "year", 1, true);
        var dto = new CreateCheckoutDto();
        dto.setPlanId(plan.getId());
        dto.setPriceId(UUID.randomUUID());
        when(getPlan.execute(dto.getPlanId())).thenReturn(plan);
        when(getPrice.execute(dto.getPriceId())).thenReturn(price);

        assertThatThrownBy(() -> useCase.execute(dto, UUID.randomUUID())).isInstanceOf(PriceNotFoundException.class);
        price.setPlan(plan);
        price.setActive(false);
        assertThatThrownBy(() -> useCase.execute(dto, UUID.randomUUID())).isInstanceOf(PriceNotFoundException.class);
        verifyNoInteractions(getAccount, stripeCheckout, commands);
    }
}
