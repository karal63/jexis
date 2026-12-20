package com.jexis.jexis_backend.cardholder.presentation;

import com.jexis.jexis_backend.audit.application.CardAudit;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import com.jexis.jexis_backend.auth.application.dto.AuthUser;
import com.jexis.jexis_backend.auth.infrastructure.security.JwtUtil;
import com.jexis.jexis_backend.cardholder.application.security.CardHolderAuthorization;
import com.jexis.jexis_backend.cardholder.application.security.CardHolderCreationAuthorization;
import com.jexis.jexis_backend.cardholder.application.useCases.CreateCardHolderUseCase;
import com.jexis.jexis_backend.common.dtoHelpers.DtoHelper;
import com.jexis.jexis_backend.common.web.error.GlobalExceptionHandler;
import com.jexis.jexis_backend.member.application.useCases.CanAccessUseCase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class CreateCardHolderEndpointTest {
    private final UUID accountId = UUID.randomUUID();
    private final UUID ownerId = UUID.randomUUID();
    private final UUID memberId = UUID.randomUUID();
    private final CreateCardHolderUseCase createCardHolder = mock(CreateCardHolderUseCase.class);
    private final CardHolderAuthorization roles = mock(CardHolderAuthorization.class);
    private final CanAccessUseCase membership = mock(CanAccessUseCase.class);
    private final JwtUtil jwt = new JwtUtil("a".repeat(32), "b".repeat(32));
    private final CardHolderCreationAuthorization authorization = new CardHolderCreationAuthorization(
            roles, membership, jwt, mock(CardAudit.class));
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        var controller = new CardHolderController(null, null, createCardHolder, null, null,
                mock(DtoHelper.class), null, authorization, null);
        mvc = MockMvcBuilders.standaloneSetup(controller)
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
        when(roles.canCreate(ownerId, accountId)).thenReturn(true);
        when(membership.execute(memberId, accountId)).thenReturn(true);
    }

    @AfterEach
    void cleanUp() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void invitedMemberCreatesTheirOwnCardholderWithServerRecordedAcceptance() throws Exception {
        signIn(ownerId);
        mvc.perform(post("/accounts/{id}/card-holders/invitations/{userId}", accountId, memberId))
                .andExpect(status().isOk()).andExpect(jsonPath("$.token").isString());
        String invitation = authorization.invite(ownerId, accountId, memberId);
        assertThat(jwt.validateAccessToken(invitation)).isFalse();

        signIn(memberId);
        Instant before = Instant.now();
        mvc.perform(create(accountId, memberId, "true", invitation))
                .andExpect(status().isOk());
        verify(createCardHolder).execute(argThat(body -> body.userId().equals(memberId)),
                argThat(acceptance -> acceptance.ipAddress().equals("192.0.2.10")
                        && acceptance.userAgent().equals("Cardholder browser")
                        && !acceptance.acceptedAt().isBefore(before)));
    }

    @Test
    void rejectsConsentForAnotherMemberAndInvitationsForAnotherAccount() throws Exception {
        String invitation = authorization.invite(ownerId, accountId, memberId);
        signIn(ownerId);
        mvc.perform(create(accountId, memberId, "true", invitation)).andExpect(status().isForbidden());

        signIn(memberId);
        UUID otherAccount = UUID.randomUUID();
        when(membership.execute(memberId, otherAccount)).thenReturn(true);
        mvc.perform(create(otherAccount, memberId, "true", invitation)).andExpect(status().isForbidden());
        mvc.perform(create(accountId, memberId, "true", null)).andExpect(status().isForbidden());
        mvc.perform(post("/accounts/{id}/card-holders/invitations/{userId}", accountId, memberId))
                .andExpect(status().isForbidden());

        when(roles.canCreate(ownerId, accountId)).thenReturn(false);
        mvc.perform(create(accountId, memberId, "true", invitation)).andExpect(status().isForbidden());
        verifyNoInteractions(createCardHolder);
    }

    @ParameterizedTest
    @ValueSource(strings = {"false", "null"})
    void rejectsMissingOrDeclinedConsent(String acceptsTerms) throws Exception {
        signIn(ownerId);
        mvc.perform(create(accountId, ownerId, acceptsTerms, null)).andExpect(status().isBadRequest());
        verifyNoInteractions(createCardHolder);
    }

    private MockHttpServletRequestBuilder create(UUID account, UUID user, String acceptsTerms, String invitation) {
        return post("/card-holder/create")
                .contentType(MediaType.APPLICATION_JSON)
                .header("User-Agent", "Cardholder browser")
                .with(request -> {
                    request.setRemoteAddr("192.0.2.10");
                    return request;
                })
                .content("""
                        {"accountId":"%s","userId":"%s","addressLine1":"Main Street",
                         "city":"San Francisco","state":"CA","country":"US","postalCode":"94111",
                         "dateOfBirth":"1990-05-16","acceptsIssuingTerms":%s,"invitation":%s}
                        """.formatted(account, user, acceptsTerms, invitation == null ? "null" : "\"" + invitation + "\""));
    }

    private void signIn(UUID userId) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                new AuthUser(userId, "Name", "user@example.com", true, List.of()), null, List.of()));
    }
}
