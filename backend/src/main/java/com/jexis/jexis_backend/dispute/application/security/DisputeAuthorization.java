package com.jexis.jexis_backend.dispute.application.security;

import com.jexis.jexis_backend.card.application.useCases.GetCardUseCase;
import com.jexis.jexis_backend.card.domain.entities.Card;
import com.jexis.jexis_backend.dispute.application.dto.DisputeReason;
import com.jexis.jexis_backend.dispute.application.useCases.GetDisputeUseCase;
import com.jexis.jexis_backend.dispute.domain.entities.Dispute;
import com.jexis.jexis_backend.member.application.useCases.CanAccessUseCase;
import com.jexis.jexis_backend.member.application.useCases.HasRoleUseCase;
import com.jexis.jexis_backend.member.domain.enums.Role;
import com.jexis.jexis_backend.transaction.application.useCases.GetTransactionUseCase;
import com.jexis.jexis_backend.transaction.domain.entities.Transaction;
import com.jexis.jexis_backend.admin.AdminAuthorization;
import com.jexis.jexis_backend.admin.AdminPermission;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class DisputeAuthorization {
    private final HasRoleUseCase hasRoleUseCase;
    private final GetDisputeUseCase getDisputeUseCase;
    private final GetCardUseCase getCardUseCase;
    private final AdminAuthorization admin;
    private final GetTransactionUseCase getTransactionUseCase;
    private final CanAccessUseCase canAccess;

    public boolean canViewTransactionDispute(UUID userId, UUID accountId, UUID transactionId) {
        Transaction transaction = getTransactionUseCase.execute(accountId, transactionId);
        return customerAccess(userId, accountId, transaction) || admin.hasPlatform(AdminPermission.DISPUTES_READ);
    }

    private boolean customerAccess(UUID userId, UUID accountId, Transaction transaction) {
        return hasRoleUseCase.execute(userId, accountId, Role.OWNER)
                || hasRoleUseCase.execute(userId, accountId, Role.ADMIN)
                || (canAccess.execute(userId, accountId) && isCardOwner(transaction, userId));
    }

    public boolean canCreateDispute(UUID userId, UUID accountId, UUID transactionId) {
        return canSubmit(userId, accountId, transactionId, DisputeReason.fraudulent);
    }

    public boolean canSubmit(UUID userId, UUID accountId, UUID transactionId, DisputeReason reason) {
        Transaction transaction = getTransactionUseCase.execute(accountId, transactionId);
        return (reason == DisputeReason.fraudulent && customerAccess(userId, accountId, transaction))
                || admin.has(AdminPermission.DISPUTES_SUBMIT);
    }

    public boolean canViewPersonalTransaction(UUID userId, UUID accountId, UUID transactionId) {
        return canAccess.execute(userId, accountId)
                && isCardOwner(getTransactionUseCase.execute(accountId, transactionId), userId);
    }

    public boolean canView(UUID userId, UUID disputeId) {
        Dispute dispute = getDisputeUseCase.execute(disputeId);
        UUID accountId = dispute.getWallet().getAccount().getId();

        return hasRoleUseCase.execute(userId, accountId, Role.OWNER)
                || hasRoleUseCase.execute(userId, accountId, Role.ADMIN)
                || isCardOwner(dispute.getTransaction(), userId)
                || admin.hasPlatform(AdminPermission.DISPUTES_READ);
    }

    public boolean canViewCardDisputes(UUID userId, UUID cardId) {
        Card card = getCardUseCase.execute(cardId);
        UUID accountId = card.getCardHolder().getAccount().getId();

        return hasRoleUseCase.execute(userId, accountId, Role.OWNER)
                || hasRoleUseCase.execute(userId, accountId, Role.ADMIN)
                || card.getUser().getId().equals(userId)
                || admin.hasPlatform(AdminPermission.DISPUTES_READ);
    }

    private boolean isCardOwner(Transaction transaction, UUID userId) {
        return transaction.getCard() != null
                && transaction.getCard().getUser().getId().equals(userId);
    }
}
