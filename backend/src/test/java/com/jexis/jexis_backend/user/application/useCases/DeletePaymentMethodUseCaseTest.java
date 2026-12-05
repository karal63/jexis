package com.jexis.jexis_backend.user.application.useCases;

import com.jexis.jexis_backend.stripe.application.useCases.DetachStripePaymentMethodUseCase;
import com.jexis.jexis_backend.stripe.application.useCases.IsStripePaymentMethodInUseUseCase;
import com.jexis.jexis_backend.subscription.infrastructure.PendingSubscriptionOperationRepository;
import com.jexis.jexis_backend.user.domain.entities.User;
import com.jexis.jexis_backend.user.domain.exceptions.PaymentMethodInUseException;
import com.jexis.jexis_backend.user.domain.exceptions.PaymentMethodNotFoundException;
import com.stripe.model.PaymentMethod;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

class DeletePaymentMethodUseCaseTest {
    private final GetUserUseCase getUser = mock(GetUserUseCase.class);
    private final GetPaymentMethodUseCase getMethod = mock(GetPaymentMethodUseCase.class);
    private final DetachStripePaymentMethodUseCase detach = mock(DetachStripePaymentMethodUseCase.class);
    private final IsStripePaymentMethodInUseUseCase isInUse = mock(IsStripePaymentMethodInUseUseCase.class);
    private final PendingSubscriptionOperationRepository pendingSubscriptions = mock(PendingSubscriptionOperationRepository.class);
    private final DeletePaymentMethodUseCase delete = new DeletePaymentMethodUseCase(
            getUser, getMethod, detach, isInUse, pendingSubscriptions);
    private final UUID userId = UUID.randomUUID();
    private final PaymentMethod method = new PaymentMethod();

    @BeforeEach
    void setUp() {
        var user = new User();
        user.setStripeCustomerId("cus_user");
        method.setCustomer("cus_user");
        when(getUser.lockForBilling(userId)).thenReturn(user);
        when(getMethod.execute("cus_user", "pm_card")).thenReturn(method);
    }

    @Test
    void refusesToDetachACardUsedByStripeBilling() {
        when(isInUse.execute("cus_user", "pm_card")).thenReturn(true);

        assertThatThrownBy(() -> delete.execute(userId, "pm_card")).isInstanceOf(PaymentMethodInUseException.class);
        verifyNoInteractions(detach);
    }

    @Test
    void refusesToDetachACardReservedByASubscriptionInProgress() {
        when(pendingSubscriptions.existsByUserIdAndPaymentMethodIdAndStripeSubscriptionIdIsNull(userId, "pm_card"))
                .thenReturn(true);

        assertThatThrownBy(() -> delete.execute(userId, "pm_card")).isInstanceOf(PaymentMethodInUseException.class);
        verifyNoInteractions(isInUse, detach);
    }

    @Test
    void detachesAnUnusedCardBelongingToTheUser() {
        delete.execute(userId, "pm_card");

        verify(detach).execute("pm_card");
    }

    @Test
    void refusesToDetachAnotherCustomersCard() {
        method.setCustomer("cus_other");

        assertThatThrownBy(() -> delete.execute(userId, "pm_card")).isInstanceOf(PaymentMethodNotFoundException.class);
        verifyNoInteractions(detach, isInUse);
    }
}
