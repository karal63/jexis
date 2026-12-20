package com.jexis.jexis_backend.card.application.useCases;

import com.jexis.jexis_backend.audit.application.CardAudit;
import com.jexis.jexis_backend.account.application.useCases.*;
import com.jexis.jexis_backend.account.domain.entities.Account;
import com.jexis.jexis_backend.account.domain.enums.AccountResource;
import com.jexis.jexis_backend.account.domain.exception.ResourceLimitException;
import com.jexis.jexis_backend.card.application.dto.CreateCardDto;
import com.jexis.jexis_backend.card.domain.exceptions.UserIsNotMemberException;
import com.jexis.jexis_backend.card.infrastructure.CardRepository;
import com.jexis.jexis_backend.cardholder.application.useCases.GetCardHolderUseCase;
import com.jexis.jexis_backend.cardholder.domain.entities.CardHolder;
import com.jexis.jexis_backend.member.application.useCases.CanAccessUseCase;
import com.jexis.jexis_backend.stripe.application.useCases.CreateStripeCardUseCase;
import com.jexis.jexis_backend.user.domain.entities.User;
import com.jexis.jexis_backend.wallet.application.useCases.GetWalletUseCase;
import com.jexis.jexis_backend.wallet.domain.entities.Wallet;
import java.util.UUID;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CreateCardLimitTest {
    @Mock CardAudit audit;
    @Mock CardRepository cards;
    @Mock CreateStripeCardUseCase stripe;
    @Mock GetCardHolderUseCase holders;
    @Mock GetWalletUseCase wallets;
    @Mock CanAccessUseCase access;
    @Mock LockAccountUseCase lock;
    @Mock CheckAccountResourceLimitUseCase limits;
    @InjectMocks CreateCardUseCase useCase;
    CreateCardDto dto;
    Account account;
    CardHolder holder;
    Wallet wallet;
    User member;

    @BeforeEach void setup() {
        dto = new CreateCardDto();
        dto.setAccountId(UUID.randomUUID());
        dto.setCardHolderId(UUID.randomUUID()); dto.setWalletId(UUID.randomUUID());
        account = new Account(); account.setId(dto.getAccountId());
        account.setConnectAccountId("acct_test");
        member = mock(User.class);
        holder = new CardHolder(); holder.setAccount(account); holder.setUser(member);
        holder.setStripeCardHolderId("ich_test");
        wallet = new Wallet("test", "fa_test", account);
        when(holders.execute(dto.getCardHolderId())).thenReturn(holder);
        when(wallets.execute(dto.getWalletId())).thenReturn(wallet);
    }
    @Test void deniedCapacityNeverIssuesOrSavesCard() {
        when(member.getId()).thenReturn(UUID.randomUUID());
        when(access.execute(member.getId(), dto.getAccountId())).thenReturn(true);
        doThrow(new ResourceLimitException(403, "LIMIT_EXCEEDED", "Denied"))
                .when(limits).requireCapacity(dto.getAccountId(), AccountResource.CARDS, 1);
        assertThatThrownBy(() -> useCase.execute(dto)).isInstanceOf(ResourceLimitException.class);
        verify(lock).execute(dto.getAccountId());
        verifyNoInteractions(stripe, cards);
    }
    @Test void crossAccountWalletDeniedBeforeCheckingLimit() {
        Account other = new Account(); other.setId(UUID.randomUUID()); wallet.setAccount(other);
        assertThatThrownBy(() -> useCase.execute(dto)).isInstanceOf(ResourceLimitException.class);
        verifyNoInteractions(limits, stripe, cards);
    }
    @Test void crossAccountHolderDeniedBeforeCheckingLimit() {
        Account other = new Account(); other.setId(UUID.randomUUID()); holder.setAccount(other);
        assertThatThrownBy(() -> useCase.execute(dto)).isInstanceOf(ResourceLimitException.class);
        verifyNoInteractions(limits, stripe, cards);
    }

    @Test void issuesCardForTheLinkedMemberWithoutAUserIdInTheRequest() {
        UUID userId = UUID.randomUUID();
        when(member.getId()).thenReturn(userId);
        when(access.execute(userId, dto.getAccountId())).thenReturn(true);
        when(lock.execute(dto.getAccountId())).thenReturn(account);
        var stripeCard = new com.stripe.model.issuing.Card();
        stripeCard.setId("ic_test");
        stripeCard.setStatus("active");
        when(stripe.execute("ich_test", "fa_test", "acct_test", "USD")).thenReturn(stripeCard);
        when(cards.save(any())).thenAnswer(invocation -> invocation.getArgument(0));

        assertThat(useCase.execute(dto).getUser()).isSameAs(member);
    }

    @Test void legacyUserIdCannotOverrideTheCardholderMember() {
        dto.setUserId(UUID.randomUUID());
        when(member.getId()).thenReturn(UUID.randomUUID());

        assertThatThrownBy(() -> useCase.execute(dto))
                .isInstanceOfSatisfying(ResourceLimitException.class,
                        exception -> assertThat(exception.getCode()).isEqualTo("CARDHOLDER_USER_MISMATCH"));
        verifyNoInteractions(access, limits, stripe, cards);
    }

    @Test void formerAccountMemberCannotReceiveAnotherCard() {
        UUID userId = UUID.randomUUID();
        when(member.getId()).thenReturn(userId);

        assertThatThrownBy(() -> useCase.execute(dto)).isInstanceOf(UserIsNotMemberException.class);
        verify(access).execute(userId, dto.getAccountId());
        verifyNoInteractions(limits, stripe, cards);
    }
}
