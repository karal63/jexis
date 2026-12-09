package com.jexis.jexis_backend.externalAccount.presentation;

import com.jexis.jexis_backend.common.dtoHelpers.DtoHelper;
import com.jexis.jexis_backend.externalAccount.application.useCases.GetAccountExternalAccountsUseCase;
import com.jexis.jexis_backend.externalAccount.application.useCases.GetCurrentExternalBanksUseCase;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.List;
import java.util.UUID;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class ExternalAccountControllerTest {
    @Test
    void currentQueryUsesStripeEvenWhenThereAreNoAttachedBanks() throws Exception {
        UUID accountId = UUID.randomUUID();
        var stored = mock(GetAccountExternalAccountsUseCase.class);
        var live = mock(GetCurrentExternalBanksUseCase.class);
        when(live.execute(accountId)).thenReturn(List.of());
        var controller = new ExternalAccountController(null, stored, live, null, mock(DtoHelper.class));
        var mvc = MockMvcBuilders.standaloneSetup(controller).build();

        mvc.perform(get("/accounts/{accountId}/external-accounts", accountId).param("current", "true"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.items").isEmpty());

        verify(live).execute(accountId);
        verifyNoInteractions(stored);
    }
}
