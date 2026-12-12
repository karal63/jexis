package com.jexis.jexis_backend.cardholder.presentation;

import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import com.jexis.jexis_backend.account.domain.entities.Account;
import com.jexis.jexis_backend.cardholder.application.useCases.GetCardHolderUseCase;
import com.jexis.jexis_backend.cardholder.domain.entities.CardHolder;
import com.jexis.jexis_backend.common.dtoHelpers.DtoHelper;
import com.jexis.jexis_backend.member.application.useCases.GetMemberUseCase;
import com.jexis.jexis_backend.member.domain.entities.Member;
import com.jexis.jexis_backend.member.domain.enums.Role;
import com.jexis.jexis_backend.member.infrastructure.MemberRepository;
import com.jexis.jexis_backend.user.domain.entities.User;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class CardHolderDetailsEndpointTest {
    private static final String DETAILS = "/accounts/{accountId}/card-holders/{cardHolderId}";
    private final Account account = new Account();
    private final User user = new User();
    private final CardHolder cardHolder = new CardHolder();
    private final MemberRepository members = mock(MemberRepository.class);
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        user.setId(UUID.randomUUID());
        account.setId(UUID.randomUUID());
        account.setOwner(user);
        cardHolder.setId(UUID.randomUUID());
        cardHolder.setAccount(account);
        cardHolder.setUser(user);
        var getCardHolder = mock(GetCardHolderUseCase.class);
        when(getCardHolder.execute(cardHolder.getId())).thenReturn(cardHolder);
        var controller = new CardHolderController(null, getCardHolder, null, null, null,
                new DtoHelper(null), null, null, new GetMemberUseCase(members));
        mvc = MockMvcBuilders.standaloneSetup(controller).build();
    }

    @Test
    void returnsTheMembershipIdAndAccountDisplayName() throws Exception {
        var member = new Member(account, user, Role.OWNER);
        member.setId(UUID.randomUUID());
        member.setDisplayName("Jane at Acme");
        when(members.findByAccountIdAndUserId(account.getId(), user.getId())).thenReturn(Optional.of(member));

        mvc.perform(get(DETAILS, account.getId(), cardHolder.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.member.id").value(member.getId().toString()))
                .andExpect(jsonPath("$.member.effectiveDisplayName").value("Jane at Acme"));
    }

    @Test
    void returnsCardholderDetailsWithoutAReferenceWhenTheMembershipIsMissing() throws Exception {
        mvc.perform(get(DETAILS, account.getId(), cardHolder.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(cardHolder.getId().toString()))
                .andExpect(jsonPath("$.member").doesNotHaveJsonPath());
    }
}
