package com.jexis.jexis_backend.card.presentation;

import com.jexis.jexis_backend.account.domain.entities.Account;
import com.jexis.jexis_backend.auth.application.dto.AuthUser;
import com.jexis.jexis_backend.card.application.dto.CreateEphemeralKeyDto;
import com.jexis.jexis_backend.card.application.security.CardAuthorization;
import com.jexis.jexis_backend.card.application.useCases.GetCardUseCase;
import com.jexis.jexis_backend.card.application.useCases.GetEphemeralKeyUseCase;
import com.jexis.jexis_backend.card.domain.entities.Card;
import com.jexis.jexis_backend.cardholder.domain.entities.CardHolder;
import com.jexis.jexis_backend.common.web.error.GlobalExceptionHandler;
import com.jexis.jexis_backend.member.application.useCases.HasRoleUseCase;
import com.jexis.jexis_backend.member.domain.enums.Role;
import com.jexis.jexis_backend.stripe.application.useCases.GetStripeEphemeralKeyUseCase;
import com.jexis.jexis_backend.user.domain.entities.User;
import com.jexis.jexis_backend.wallet.domain.entities.Wallet;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class CardRevealEndpointTest {
    @Configuration
    @EnableMethodSecurity
    static class Config {
        @Bean GetCardUseCase cards() { return mock(GetCardUseCase.class); }
        @Bean HasRoleUseCase roles() { return mock(HasRoleUseCase.class); }
        @Bean GetStripeEphemeralKeyUseCase stripe() { return mock(GetStripeEphemeralKeyUseCase.class); }

        @Bean CardAuthorization cardAuthorization(GetCardUseCase cards, HasRoleUseCase roles) {
            return new CardAuthorization(roles, cards, null);
        }

        @Bean CardController controller(GetCardUseCase cards, GetStripeEphemeralKeyUseCase stripe) {
            return new CardController(null, cards, null, null, null, null, null, null, null,
                    new GetEphemeralKeyUseCase(stripe, cards));
        }
    }

    private final UUID accountId = UUID.randomUUID();
    private final UUID cardId = UUID.randomUUID();
    private final UUID assignedUserId = UUID.randomUUID();
    private AnnotationConfigApplicationContext context;
    private MockMvc mvc;
    private GetStripeEphemeralKeyUseCase stripe;

    @BeforeEach
    void setUp() {
        context = new AnnotationConfigApplicationContext(Config.class);
        mvc = MockMvcBuilders.standaloneSetup(context.getBean(CardController.class))
                .setControllerAdvice(new GlobalExceptionHandler()).build();
        stripe = context.getBean(GetStripeEphemeralKeyUseCase.class);

        User assignedUser = new User();
        assignedUser.setId(assignedUserId);
        Account account = mock(Account.class);
        when(account.getId()).thenReturn(accountId);
        when(account.getConnectAccountId()).thenReturn("acct_test");
        CardHolder holder = mock(CardHolder.class);
        when(holder.getAccount()).thenReturn(account);
        Wallet wallet = mock(Wallet.class);
        when(wallet.getAccount()).thenReturn(account);
        Card card = mock(Card.class);
        when(card.getUser()).thenReturn(assignedUser);
        when(card.getStripeCardId()).thenReturn("ic_test");
        when(card.getCardHolder()).thenReturn(holder);
        when(card.getTreasuryAccount()).thenReturn(wallet);
        when(context.getBean(GetCardUseCase.class).execute(cardId)).thenReturn(card);
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
        context.close();
    }

    @Test
    void assignedUserCanStartARevealAndGetANonCacheableKey() throws Exception {
        signIn(assignedUserId);
        var nonce = new CreateEphemeralKeyDto("test_nonce");
        when(stripe.execute("ic_test", "acct_test", nonce)).thenReturn("ek_test");

        mvc.perform(post("/cards/{id}/display-session", cardId))
                .andExpect(status().isOk()).andExpect(jsonPath("$.stripeCardId").value("ic_test"));
        verifyNoInteractions(stripe);
        mvc.perform(post("/cards/{id}/ephemeral-key", cardId).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nonce\":\"test_nonce\"}"))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.ephemeralKeySecret").value("ek_test"));
        verify(stripe).execute("ic_test", "acct_test", nonce);
    }

    @ParameterizedTest
    @EnumSource(Role.class)
    void unassignedAccountUsersCannotStartARevealOrGetAKey(Role role) throws Exception {
        UUID userId = UUID.randomUUID();
        signIn(userId);
        when(context.getBean(HasRoleUseCase.class).execute(userId, accountId, role)).thenReturn(true);

        mvc.perform(post("/cards/{id}/display-session", cardId)).andExpect(status().isForbidden());
        mvc.perform(post("/cards/{id}/ephemeral-key", cardId).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nonce\":\"test_nonce\"}")).andExpect(status().isForbidden());
        verifyNoInteractions(stripe);
    }

    private void signIn(UUID userId) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                new AuthUser(userId, "Test", "test@example.com", true, List.of()), null, List.of()));
    }
}
