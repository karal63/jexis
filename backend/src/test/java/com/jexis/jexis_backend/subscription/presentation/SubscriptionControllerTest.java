package com.jexis.jexis_backend.subscription.presentation;

import com.jexis.jexis_backend.common.dtoHelpers.DtoHelper;
import com.jexis.jexis_backend.plan.domain.entities.Plan;
import com.jexis.jexis_backend.subscription.application.dto.AccountSubscriptionPlanResponseDto;
import com.jexis.jexis_backend.subscription.application.useCases.GetActiveAccountSubscriptionUseCase;
import com.jexis.jexis_backend.subscription.domain.entities.Subscription;
import com.jexis.jexis_backend.subscription.domain.enums.SubscriptionStatus;
import com.jexis.jexis_backend.subscription.domain.exceptions.SubscriptionNotFoundException;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SubscriptionControllerTest {
    @Mock
    private GetActiveAccountSubscriptionUseCase getActiveAccountSubscriptionUseCase;
    @Mock
    private DtoHelper dtoHelper;
    @InjectMocks
    private SubscriptionController controller;

    @Test
    void missingActiveSubscriptionRaisesDomainNotFoundBeforeMapping() {
        assertThatThrownBy(() -> controller.getAccountSubscription(UUID.randomUUID()))
                .isInstanceOf(SubscriptionNotFoundException.class);
        verifyNoInteractions(dtoHelper);
    }

    @Test
    void returnsTheAccountsCurrentPlanAndBillingPeriod() {
        UUID accountId = UUID.randomUUID();
        Plan plan = new Plan();
        plan.setId(UUID.randomUUID());
        plan.setName("Growth");
        plan.setCode("growth");
        Subscription subscription = new Subscription();
        subscription.setId(UUID.randomUUID());
        subscription.setPlan(plan);
        subscription.setStatus(SubscriptionStatus.ACTIVE);
        subscription.setStripeSubscriptionId("sub_growth");
        subscription.setCurrentPeriodEnd(LocalDateTime.of(2027, 1, 15, 12, 0));
        when(getActiveAccountSubscriptionUseCase.execute(accountId)).thenReturn(subscription);

        assertThat(controller.getAccountSubscriptionPlan(accountId))
                .isEqualTo(new AccountSubscriptionPlanResponseDto(
                        plan.getId(), "Growth", "growth", subscription.getId(), SubscriptionStatus.ACTIVE,
                        Instant.parse("2027-01-15T12:00:00Z"), false, true
                ));
        subscription.setCancelAtPeriodEnd(true);
        assertThat(controller.getAccountSubscriptionPlan(accountId).cancelAtPeriodEnd()).isTrue();
        assertThat(controller.getAccountSubscriptionPlan(accountId).canCancel()).isFalse();
        verifyNoInteractions(dtoHelper);
    }
}
