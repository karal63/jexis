package com.jexis.jexis_backend.admin;

import com.jexis.jexis_backend.entitlement.domain.entities.*;
import com.jexis.jexis_backend.plan.application.dto.SetDefaultPriceDto;
import com.jexis.jexis_backend.plan.application.useCases.*;
import com.jexis.jexis_backend.plan.domain.entities.*;
import com.jexis.jexis_backend.plan.infrastructure.PlanRepository;
import com.jexis.jexis_backend.stripe.application.useCases.plan.price.SetStripeDefaultPriceUseCase;
import java.util.*;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class AdminAssignmentTest {
    @Test
    void preservesOmissionsRequiresExplicitRemovalAndRejectsStaleSnapshots() {
        var cards = UUID.randomUUID();
        var seats = UUID.randomUUID();
        var original = Map.of(cards, "3", seats, "5");
        var edit = new AdminAssignmentController.Edit(original, Map.of(cards, "1"), null, null);
        assertEquals(Map.of(cards, "1", seats, "5"), edit.apply(original));
        assertThrows(BillingConflict.class, () -> edit.apply(Map.of(cards, "3", seats, "6")));
        var remove = new AdminAssignmentController.Edit(original, Collections.singletonMap(cards, null), null, null);
        assertEquals(Map.of(seats, "5"), remove.apply(original));
    }

    @Test
    void capacityIsNonnegativeAndCannotOverflow() {
        var definition = new Entitlement("max_members", "limit", "");
        for (var invalid : List.of("-1", "2.5", "9223372036854775808", "unlimited"))
            assertThrows(AssignmentValue.InvalidValue.class, () -> AssignmentValue.validate(definition, invalid));
        AssignmentValue.validate(definition, "0");
        AssignmentValue.validate(new Entitlement("exports", "feature", ""), "true");
    }

    @Test
    void refusesInactiveOrForeignDefaultsBeforeStripe() {
        var plans = mock(GetPlanUseCase.class);
        var prices = mock(GetPlanPriceUseCase.class);
        var provider = mock(SetStripeDefaultPriceUseCase.class);
        var service = new SetDefaultPriceUseCase(plans, mock(PlanRepository.class), prices, provider);
        var plan = new Plan();
        plan.setId(UUID.randomUUID());
        plan.setStripePlanId("prod_1");
        var id = UUID.randomUUID();
        var price = new Price(new Plan(), "price_1", "usd", 100L, "month", 1, true);
        when(plans.execute(plan.getId())).thenReturn(plan);
        when(prices.execute(id)).thenReturn(price);
        assertThrows(BillingConflict.class, () -> service.execute(plan.getId(), new SetDefaultPriceDto(id)));
        price.setPlan(plan);
        price.setActive(false);
        assertThrows(BillingConflict.class, () -> service.execute(plan.getId(), new SetDefaultPriceDto(id)));
        verifyNoInteractions(provider);
    }
}
