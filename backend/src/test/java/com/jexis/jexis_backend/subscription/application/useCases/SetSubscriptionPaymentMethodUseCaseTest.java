package com.jexis.jexis_backend.subscription.application.useCases;

import com.jexis.jexis_backend.stripe.application.useCases.subscription.GetStripeSubscriptionUseCase;
import com.jexis.jexis_backend.stripe.application.useCases.subscription.SetStripeSubscriptionPaymentMethodUseCase;
import com.jexis.jexis_backend.subscription.application.dto.SetSubscriptionPaymentMethodDto;
import com.jexis.jexis_backend.subscription.domain.entities.Subscription;
import com.jexis.jexis_backend.subscription.domain.exceptions.ForbiddenException;
import com.jexis.jexis_backend.subscription.domain.exceptions.SubscriptionPaymentMethodNotEligibleException;
import com.jexis.jexis_backend.subscription.infrastructure.SubscriptionRepository;
import com.jexis.jexis_backend.user.application.useCases.GetPaymentMethodUseCase;
import com.jexis.jexis_backend.user.application.useCases.GetUserUseCase;
import com.jexis.jexis_backend.user.domain.entities.User;
import com.stripe.model.PaymentMethod;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

class SetSubscriptionPaymentMethodUseCaseTest {
    private final SetStripeSubscriptionPaymentMethodUseCase updateStripe = mock(SetStripeSubscriptionPaymentMethodUseCase.class);
    private final GetSubscriptionUseCase getSubscription = mock(GetSubscriptionUseCase.class);
    private final GetStripeSubscriptionUseCase getStripeSubscription = mock(GetStripeSubscriptionUseCase.class);
    private final GetPaymentMethodUseCase getMethod = mock(GetPaymentMethodUseCase.class);
    private final GetUserUseCase getUser = mock(GetUserUseCase.class);
    private final SubscriptionRepository subscriptions = mock(SubscriptionRepository.class);
    private final SetSubscriptionPaymentMethodUseCase update = new SetSubscriptionPaymentMethodUseCase(mock(com.jexis.jexis_backend.audit.application.SubscriptionAudit.class),
            updateStripe, getSubscription, getStripeSubscription, getMethod, getUser, subscriptions);
    private final User payer = new User();
    private final Subscription subscription = new Subscription();
    private final SetSubscriptionPaymentMethodDto request = new SetSubscriptionPaymentMethodDto("pm_new");

    @BeforeEach
    void setUp() {
        payer.setId(UUID.randomUUID());
        payer.setStripeCustomerId("cus_payer");
        subscription.setId(UUID.randomUUID());
        subscription.setUser(payer);
        subscription.setStripeSubscriptionId("sub_account");
        subscription.setStripePaymentMethodId("pm_old");
        when(getSubscription.execute(subscription.getId())).thenReturn(subscription);
    }

    @ParameterizedTest
    @ValueSource(strings = {"card", "link", "amazon_pay"})
    void updatesTheSubscriptionWithASupportedMethodFromItsStripeCustomer(String type) {
        var stripeSubscription = new com.stripe.model.Subscription();
        stripeSubscription.setCustomer("cus_payer");
        var method = new PaymentMethod();
        method.setId("pm_new");
        method.setCustomer("cus_payer");
        method.setType(type);
        if ("card".equals(type)) {
            method.setCard(new PaymentMethod.Card());
        }
        when(getUser.lockForBilling(payer.getId())).thenReturn(payer);
        when(getStripeSubscription.execute("sub_account")).thenReturn(stripeSubscription);
        when(getMethod.execute("cus_payer", "pm_new")).thenReturn(method);

        update.execute(subscription.getId(), request, payer.getId());

        verify(updateStripe).execute("sub_account", "pm_new");
        verify(subscriptions).updateStripePaymentMethodId(subscription.getId(), "pm_new");
    }

    @Test
    void anAccountManagerCannotUseTheirOwnCustomerForSomeoneElsesSubscription() {
        assertThatThrownBy(() -> update.execute(subscription.getId(), request, UUID.randomUUID()))
                .isInstanceOf(ForbiddenException.class);

        verifyNoInteractions(updateStripe, getStripeSubscription, getMethod);
    }

    @Test
    void verifiesTheActualStripeCustomerBeforeChangingTheCard() {
        var stripeSubscription = new com.stripe.model.Subscription();
        stripeSubscription.setCustomer("cus_other");
        when(getUser.lockForBilling(payer.getId())).thenReturn(payer);
        when(getStripeSubscription.execute("sub_account")).thenReturn(stripeSubscription);

        assertThatThrownBy(() -> update.execute(subscription.getId(), request, payer.getId()))
                .isInstanceOf(ForbiddenException.class);
        verifyNoInteractions(updateStripe, getMethod);
    }

    @Test
    void respectsTheSubscriptionPaymentMethodsAllowedByStripe() {
        var stripeSubscription = new com.stripe.model.Subscription();
        stripeSubscription.setCustomer("cus_payer");
        var paymentSettings = new com.stripe.model.Subscription.PaymentSettings();
        paymentSettings.setPaymentMethodTypes(List.of("card"));
        stripeSubscription.setPaymentSettings(paymentSettings);
        var amazonPay = new PaymentMethod();
        amazonPay.setId("pm_new");
        amazonPay.setType("amazon_pay");
        amazonPay.setCustomer("cus_payer");
        when(getUser.lockForBilling(payer.getId())).thenReturn(payer);
        when(getStripeSubscription.execute("sub_account")).thenReturn(stripeSubscription);
        when(getMethod.execute("cus_payer", "pm_new")).thenReturn(amazonPay);

        assertThatThrownBy(() -> update.execute(subscription.getId(), request, payer.getId()))
                .isInstanceOf(SubscriptionPaymentMethodNotEligibleException.class);
        verifyNoInteractions(updateStripe, subscriptions);
    }
}
