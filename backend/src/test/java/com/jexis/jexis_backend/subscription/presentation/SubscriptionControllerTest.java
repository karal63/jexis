package com.jexis.jexis_backend.subscription.presentation;

import com.jexis.jexis_backend.common.dtoHelpers.DtoHelper;
import com.jexis.jexis_backend.invoice.application.useCases.GetSubscriptionInvoicesUseCase;
import com.jexis.jexis_backend.plan.application.useCases.GetPublicPlansUseCase;
import com.jexis.jexis_backend.plan.domain.entities.Plan;
import com.jexis.jexis_backend.plan.domain.entities.Price;
import com.jexis.jexis_backend.plan.domain.enums.PlanStatus;
import com.jexis.jexis_backend.subscription.application.dto.AccountSubscriptionPlanResponseDto;
import com.jexis.jexis_backend.subscription.application.useCases.GetAccountBillingSubscriptionUseCase;
import com.jexis.jexis_backend.subscription.application.useCases.GetEffectiveSubscriptionEntitlementsUseCase;
import com.jexis.jexis_backend.subscription.domain.entities.Subscription;
import com.jexis.jexis_backend.subscription.domain.enums.SubscriptionChangeType;
import com.jexis.jexis_backend.subscription.domain.enums.SubscriptionStatus;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class SubscriptionControllerTest {
    @Mock
    private GetAccountBillingSubscriptionUseCase getAccountBillingSubscriptionUseCase;
    @Mock
    private GetPublicPlansUseCase getPublicPlansUseCase;
    @Mock
    private GetSubscriptionInvoicesUseCase getSubscriptionInvoicesUseCase;
    @Mock
    private DtoHelper dtoHelper;
    @Mock
    private GetEffectiveSubscriptionEntitlementsUseCase entitlements;
    @InjectMocks
    private SubscriptionController controller;

    @Test
    void missingSubscriptionReturnsNoContentOnTheConsolidatedRoute() throws Exception {
        UUID accountId = UUID.randomUUID();
        when(getAccountBillingSubscriptionUseCase.execute(accountId)).thenReturn(Optional.empty());
        var mvc = MockMvcBuilders.standaloneSetup(controller)
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver()).build();

        mvc.perform(get("/accounts/{accountId}/active-subscription", accountId))
                .andExpect(status().isNoContent());
        mvc.perform(get("/accounts/{accountId}/subscription-plan", accountId))
                .andExpect(status().isNotFound());
        mvc.perform(get("/accounts/{accountId}/current-plan", accountId))
                .andExpect(status().isNotFound());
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
        subscription.setCurrentPeriodStart(LocalDateTime.now(ZoneOffset.UTC).minusDays(1));
        subscription.setCurrentPeriodEnd(LocalDateTime.of(2027, 1, 15, 12, 0));
        when(getAccountBillingSubscriptionUseCase.execute(accountId)).thenReturn(Optional.of(subscription));
        when(getAccountBillingSubscriptionUseCase.getCurrentPlanName(accountId, subscription)).thenReturn("Growth");

        assertThat(controller.getAccountSubscription(accountId, null).getBody())
                .isEqualTo(new AccountSubscriptionPlanResponseDto(
                        plan.getId(), "Growth", "Growth", "growth", subscription.getId(), SubscriptionStatus.ACTIVE,
                        Instant.parse("2027-01-15T12:00:00Z"), false, true, Map.of(), null, null, Map.of(), null, false, List.of()
                ));
        subscription.setCancelAtPeriodEnd(true);
        var scheduled = controller.getAccountSubscription(accountId, null).getBody();
        assertThat(scheduled.cancelAtPeriodEnd()).isTrue();
        assertThat(scheduled.canCancel()).isFalse();
        verifyNoInteractions(dtoHelper, getSubscriptionInvoicesUseCase);
    }

    @Test
    void offersDowngradeOnPastDueSubscriptionInAFutureStripeBillingPeriod() throws Exception {
        UUID accountId = UUID.randomUUID();
        UUID invoiceId = UUID.randomUUID();
        var subscription = new Subscription();
        subscription.setId(UUID.randomUUID());
        var proPlus = pricedPlan("pro-plus", "usd", 2999, "month");
        var megaPro = pricedPlan("mega-pro", "usd", 1199, "month");
        subscription.setPlan(proPlus);
        subscription.setPrice(proPlus.getDefaultPrice());
        subscription.setStatus(SubscriptionStatus.PAST_DUE);
        subscription.setStripeSubscriptionId("sub_growth");
        subscription.setCurrentPeriodStart(LocalDateTime.now(ZoneOffset.UTC).plusDays(1));
        subscription.setCurrentPeriodEnd(subscription.getCurrentPeriodStart().plusMonths(1));
        when(getAccountBillingSubscriptionUseCase.execute(accountId)).thenReturn(Optional.of(subscription));
        when(getPublicPlansUseCase.execute()).thenReturn(List.of(proPlus, megaPro));
        when(getSubscriptionInvoicesUseCase.findLatestOpenInvoiceId(subscription.getId())).thenReturn(Optional.of(invoiceId));

        MockMvcBuilders.standaloneSetup(controller)
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver()).build()
                .perform(get("/accounts/{accountId}/active-subscription", accountId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PAST_DUE"))
                .andExpect(jsonPath("$.payableInvoiceId").value(invoiceId.toString()))
                .andExpect(jsonPath("$.priceChanges['" + megaPro.getDefaultPrice().getId() + "']").value("DOWNGRADE"))
                .andExpect(jsonPath("$.user").doesNotExist())
                .andExpect(jsonPath("$.account").doesNotExist());
        verifyNoInteractions(dtoHelper);
    }

    @Test
    void classifiesPublishedPlansUsingTheSubscribedPriceAndBillingInterval() {
        UUID accountId = UUID.randomUUID();
        Plan current = pricedPlan("growth", "usd", 9900, "month");
        Price yearly = new Price(current, "price_growth_yearly", "usd", 46800L, "year", 1, true);
        yearly.setId(UUID.randomUUID());
        current.getPrices().add(yearly);
        Plan cheaper = pricedPlan("starter", "usd", 39900, "year");
        Plan dearer = pricedPlan("scale", "usd", 5900, "month");
        Plan equal = pricedPlan("equal", "usd", 46800, "year");
        Plan otherCurrency = pricedPlan("euro", "eur", 5900, "month");
        Plan free = pricedPlan("free", "usd", 0, "month");
        Plan enterprise = pricedPlan("enterprise", "usd", 59000, "month");
        Plan inactivePrice = pricedPlan("inactive-price", "usd", 5900, "month");
        inactivePrice.getDefaultPrice().setActive(false);
        var subscription = new Subscription();
        subscription.setPlan(current);
        subscription.setStatus(SubscriptionStatus.ACTIVE);
        subscription.setCurrentPeriodStart(LocalDateTime.now(ZoneOffset.UTC).minusDays(1));
        subscription.setPrice(new Price(current, "price_legacy", "usd", 3900L, "month", 1, true));
        subscription.setStripeSubscriptionId("sub_growth");
        when(getAccountBillingSubscriptionUseCase.execute(accountId)).thenReturn(Optional.of(subscription));
        when(getPublicPlansUseCase.execute())
                .thenReturn(List.of(current, cheaper, dearer, equal, otherCurrency, free, enterprise, inactivePrice));

        assertThat(controller.getAccountSubscription(accountId, null).getBody().planChanges())
                .isEqualTo(Map.of(
                        cheaper.getId(), SubscriptionChangeType.DOWNGRADE,
                        dearer.getId(), SubscriptionChangeType.UPGRADE
                ));
        assertThat(controller.getAccountSubscription(accountId, null).getBody().priceChanges())
                .containsEntry(yearly.getId(), SubscriptionChangeType.CHANGE_INTERVAL)
                .containsEntry(cheaper.getDefaultPrice().getId(), SubscriptionChangeType.DOWNGRADE)
                .containsEntry(dearer.getDefaultPrice().getId(), SubscriptionChangeType.UPGRADE);
    }

    private Plan pricedPlan(String code, String currency, long amount, String interval) {
        var plan = new Plan(null, code, code, null, true, PlanStatus.PUBLISHED);
        plan.setId(UUID.randomUUID());
        var price = new Price(plan, "price_" + code, currency, amount, interval, 1, true);
        price.setId(UUID.randomUUID());
        plan.setDefaultPrice(price);
        plan.getPrices().add(price);
        return plan;
    }
}
