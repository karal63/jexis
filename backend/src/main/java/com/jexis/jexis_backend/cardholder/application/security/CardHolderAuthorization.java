package com.jexis.jexis_backend.cardholder.application.security;

import java.util.UUID;

import com.jexis.jexis_backend.cardholder.application.useCases.GetCardHolderUseCase;
import org.springframework.stereotype.Component;

import com.jexis.jexis_backend.member.application.useCases.HasRoleUseCase;
import com.jexis.jexis_backend.member.domain.enums.Role;

@Component
public class CardHolderAuthorization {
    private final HasRoleUseCase hasRoleUseCase;
    private final GetCardHolderUseCase getCardHolderUseCase;

    public CardHolderAuthorization(HasRoleUseCase hasRoleUseCase, GetCardHolderUseCase getCardHolderUseCase) {
        this.hasRoleUseCase = hasRoleUseCase;
        this.getCardHolderUseCase = getCardHolderUseCase;
    }

    public boolean canView(UUID userId, UUID accountId) {
        return hasRoleUseCase.execute(userId, accountId, Role.OWNER)
                || hasRoleUseCase.execute(userId, accountId, Role.ADMIN);
    }

    public boolean canView(UUID userId, UUID accountId, UUID cardHolderId) {
        return canView(userId, accountId)
                && getCardHolderUseCase.execute(cardHolderId).getAccount().getId().equals(accountId);
    }

    public boolean canCreate(UUID userId, UUID accountId) {
        return canView(userId, accountId);
    }

    public boolean canEdit(UUID userId, UUID accountId, UUID cardHolderId) {
        return canView(userId, accountId, cardHolderId);
    }

    public boolean canDelete(UUID userId, UUID accountId, UUID cardHolderId) {
        return canView(userId, accountId, cardHolderId);
    }

}
