package com.jexis.jexis_backend.dispute.application.security;

import com.jexis.jexis_backend.card.domain.entities.Card;
import com.jexis.jexis_backend.card.application.useCases.GetCardUseCase;
import com.jexis.jexis_backend.dispute.application.dto.DisputeReason;
import com.jexis.jexis_backend.dispute.application.useCases.GetDisputeUseCase;
import com.jexis.jexis_backend.member.application.useCases.CanAccessUseCase;
import com.jexis.jexis_backend.member.application.useCases.HasRoleUseCase;
import com.jexis.jexis_backend.member.domain.enums.Role;
import com.jexis.jexis_backend.transaction.application.useCases.GetTransactionUseCase;
import com.jexis.jexis_backend.transaction.domain.entities.Transaction;
import com.jexis.jexis_backend.transaction.domain.exceptions.TransactionNotFoundException;
import com.jexis.jexis_backend.user.domain.entities.User;
import com.jexis.jexis_backend.admin.AdminAuthorization;
import com.jexis.jexis_backend.admin.AdminPermission;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class DisputeAuthorizationTest {
    private final UUID account = UUID.randomUUID();
    private final UUID transactionId = UUID.randomUUID();
    private final UUID cardholder = UUID.randomUUID();
    private final UUID manager = UUID.randomUUID();
    private final UUID staff = UUID.randomUUID();
    private final AdminAuthorization admin = mock(AdminAuthorization.class);
    private final HasRoleUseCase roles = mock(HasRoleUseCase.class);
    private final CanAccessUseCase access = mock(CanAccessUseCase.class);
    private final GetTransactionUseCase transactions = mock(GetTransactionUseCase.class);
    private final DisputeAuthorization authorization = new DisputeAuthorization(roles, mock(GetDisputeUseCase.class),
            mock(GetCardUseCase.class), admin, transactions, access);

    @BeforeEach
    void configure() {
        var holder = mock(User.class);
        when(holder.getId()).thenReturn(cardholder);
        var card = new Card();
        card.setUser(holder);
        var transaction = new Transaction();
        transaction.setCard(card);
        when(transactions.execute(account, transactionId)).thenReturn(transaction);
        when(access.execute(cardholder, account)).thenReturn(true);
        when(roles.execute(manager, account, Role.ADMIN)).thenReturn(true);
    }

    @Test
    void allowsMemberFraudFilingAndReservesMerchantSubmissionForPlatformStaff() {
        assertThat(authorization.canViewPersonalTransaction(cardholder, account, transactionId)).isTrue();
        assertThat(authorization.canSubmit(cardholder, account, transactionId, DisputeReason.fraudulent)).isTrue();
        assertThat(authorization.canSubmit(manager, account, transactionId, DisputeReason.fraudulent)).isTrue();
        assertThat(authorization.canSubmit(cardholder, account, transactionId, DisputeReason.duplicate)).isFalse();
        assertThat(authorization.canSubmit(manager, account, transactionId, DisputeReason.not_received)).isFalse();
        when(admin.has(AdminPermission.DISPUTES_SUBMIT)).thenReturn(true);
        assertThat(authorization.canSubmit(staff, account, transactionId, DisputeReason.not_received)).isTrue();
        assertThat(authorization.canCreateDispute(cardholder, account, transactionId)).isTrue();
    }

    @Test
    void rejectsLapsedMembershipAndCrossAccountTransactionIds() {
        when(access.execute(cardholder, account)).thenReturn(false);
        assertThat(authorization.canViewPersonalTransaction(cardholder, account, transactionId)).isFalse();
        assertThat(authorization.canSubmit(cardholder, account, transactionId, DisputeReason.fraudulent)).isFalse();

        UUID otherAccount = UUID.randomUUID();
        when(transactions.execute(otherAccount, transactionId)).thenThrow(new TransactionNotFoundException());
        assertThatThrownBy(() -> authorization.canSubmit(staff, otherAccount, transactionId, DisputeReason.duplicate))
                .isInstanceOf(TransactionNotFoundException.class);
    }
}
