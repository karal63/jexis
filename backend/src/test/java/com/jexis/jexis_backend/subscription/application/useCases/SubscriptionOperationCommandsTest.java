package com.jexis.jexis_backend.subscription.application.useCases;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import com.jexis.jexis_backend.account.application.useCases.LockAccountUseCase;
import com.jexis.jexis_backend.subscription.domain.entities.PendingSubscriptionOperation;
import com.jexis.jexis_backend.subscription.domain.entities.Subscription;
import com.jexis.jexis_backend.subscription.domain.enums.SubscriptionOperationType;
import com.jexis.jexis_backend.subscription.domain.enums.SubscriptionStatus;
import com.jexis.jexis_backend.subscription.domain.exceptions.PendingSubscriptionOperationConflictException;
import com.jexis.jexis_backend.subscription.infrastructure.PendingSubscriptionOperationRepository;
import com.jexis.jexis_backend.subscription.infrastructure.SubscriptionRepository;
import com.jexis.jexis_backend.user.application.useCases.GetUserUseCase;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;

class SubscriptionOperationCommandsTest {
    @Test
    void reservesOneStableOperationAndReusesItOnRetry() {
        PendingSubscriptionOperationRepository operations = mock(PendingSubscriptionOperationRepository.class);
        SubscriptionRepository subscriptions = mock(SubscriptionRepository.class);
        LockAccountUseCase lockAccount = mock(LockAccountUseCase.class);
        SubscriptionOperationCommands commands = new SubscriptionOperationCommands(mock(com.jexis.jexis_backend.audit.application.SubscriptionAudit.class),
                operations, subscriptions, lockAccount, mock(GetUserUseCase.class));
        UUID accountId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        UUID planId = UUID.randomUUID();
        UUID priceId = UUID.randomUUID();
        AtomicReference<PendingSubscriptionOperation> stored = new AtomicReference<>();
        when(operations.findByAccountId(accountId))
                .thenAnswer(call -> Optional.ofNullable(stored.get()));
        when(operations.save(any())).thenAnswer(call -> {
            PendingSubscriptionOperation operation = call.getArgument(0);
            stored.set(operation);
            return operation;
        });
        var first = commands.prepare(accountId, userId, planId,
                SubscriptionOperationType.CHECKOUT, null, priceId).operation();
        var retry = commands.prepare(accountId, userId, planId,
                SubscriptionOperationType.CHECKOUT, null, priceId).operation();

        assertThat(retry.getId()).isEqualTo(first.getId());
        assertThat(retry.getPriceId()).isEqualTo(priceId);
        assertThatThrownBy(() -> commands.prepare(accountId, userId, planId,
                SubscriptionOperationType.CHECKOUT, null, UUID.randomUUID()))
                .isInstanceOf(PendingSubscriptionOperationConflictException.class);
        verify(lockAccount, times(3)).execute(accountId);
        verify(operations, times(1)).save(any());
    }

    @Test
    void rejectsDifferentParametersWhileAnOperationIsPending() {
        PendingSubscriptionOperationRepository operations = mock(PendingSubscriptionOperationRepository.class);
        SubscriptionRepository subscriptions = mock(SubscriptionRepository.class);
        LockAccountUseCase lockAccount = mock(LockAccountUseCase.class);
        SubscriptionOperationCommands commands = new SubscriptionOperationCommands(mock(com.jexis.jexis_backend.audit.application.SubscriptionAudit.class),
                operations, subscriptions, lockAccount, mock(GetUserUseCase.class));
        UUID accountId = UUID.randomUUID();
        PendingSubscriptionOperation pending = new PendingSubscriptionOperation();
        pending.setId(UUID.randomUUID());
        pending.setAccountId(accountId);
        pending.setUserId(UUID.randomUUID());
        pending.setPlanId(UUID.randomUUID());
        pending.setType(SubscriptionOperationType.CHECKOUT);
        when(operations.findByAccountId(accountId)).thenReturn(Optional.of(pending));
        assertThatThrownBy(() -> commands.prepare(accountId, pending.getUserId(), UUID.randomUUID(),
                SubscriptionOperationType.CHECKOUT, null))
                .isInstanceOf(PendingSubscriptionOperationConflictException.class)
                .hasMessageContaining("already in progress");
        verify(operations).findByAccountId(accountId);
        verifyNoMoreInteractions(operations);
    }

    @Test
    void incompletePaidSubscriptionCannotStartASecondCheckout() {
        var operations = mock(PendingSubscriptionOperationRepository.class);
        var subscriptions = mock(SubscriptionRepository.class);
        var commands = new SubscriptionOperationCommands(mock(com.jexis.jexis_backend.audit.application.SubscriptionAudit.class),
                operations, subscriptions, mock(LockAccountUseCase.class), mock(GetUserUseCase.class));
        UUID accountId = UUID.randomUUID();
        var existing = new Subscription();
        existing.setStatus(SubscriptionStatus.INCOMPLETE);
        when(subscriptions.findNonTerminalPaidSubscriptions(accountId)).thenReturn(List.of(existing));

        assertThatThrownBy(() -> commands.prepare(accountId, UUID.randomUUID(), UUID.randomUUID(),
                SubscriptionOperationType.CHECKOUT, null))
                .isInstanceOf(PendingSubscriptionOperationConflictException.class);
        verify(operations, never()).save(any());
    }
}
