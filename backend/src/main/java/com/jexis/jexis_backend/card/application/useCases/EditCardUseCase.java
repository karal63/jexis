package com.jexis.jexis_backend.card.application.useCases;

import com.jexis.jexis_backend.audit.application.CardAudit;
import java.util.UUID;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.transaction.annotation.Transactional;
import com.jexis.jexis_backend.account.domain.exception.ResourceLimitException;
import com.jexis.jexis_backend.card.domain.enums.CardStatus;

import com.jexis.jexis_backend.card.application.dto.EditCardDto;
import com.jexis.jexis_backend.card.domain.entities.Card;
import com.jexis.jexis_backend.card.infrastructure.CardRepository;
import com.jexis.jexis_backend.stripe.application.useCases.UpdateStripeCardUseCase;

/**
 * EditCardUseCase
 *
 * This service class implements the use case for editing an existing card.
 * It contains only the business logic related to card editing, such as
 * validating input data and interacting with the repository to update the card.
 *
 * Author: Leo
 */
@Service
@RequiredArgsConstructor
public class EditCardUseCase {
    private final CardRepository repo;
    private final UpdateStripeCardUseCase updateStripeCard;
    private final GetLockedCardUseCase getLockedCard;
    private final CardAudit audit;

    /**
     * Edits an existing card
     *
     * Accepts a {@link EditCardDto} payload from controller, updates the card,
     * and returns the updated card.
     *
     * @param id the id of the card to be edited
     * @param dto the new status and spending limits
     * 
     * @return the updated card entity
     */
    @Transactional
    public Card execute(UUID id, EditCardDto dto) {
        Card card = getLockedCard.execute(id);

        return editLockedCard(card, dto);
    }

    @Transactional
    public Card freezeForCardholder(UUID cardId, UUID accountId, UUID userId) {
        Card card = getLockedCard.execute(cardId);
        if (!userId.equals(card.getUser().getId())
                || !accountId.equals(card.getCardHolder().getAccount().getId())
                || !accountId.equals(card.getTreasuryAccount().getAccount().getId())) {
            throw new AccessDeniedException("Only the cardholder can freeze this card from an authorization");
        }
        if (card.getStatus() != CardStatus.active) return card;
        return editLockedCard(card, new EditCardDto(CardStatus.inactive, null));
    }

    @Transactional
    public void freezeForAdmin(UUID cardId, UUID accountId) {
        Card card = getLockedCard.execute(cardId);
        if (!accountId.equals(card.getCardHolder().getAccount().getId())
                || !accountId.equals(card.getTreasuryAccount().getAccount().getId())) {
            throw new AccessDeniedException("Card does not belong to this company");
        }
        if (card.getStatus() != CardStatus.active) {
            throw new ResourceLimitException(409, "CARD_NOT_EDITABLE", "Only active cards can be frozen");
        }
        editLockedCard(card, new EditCardDto(CardStatus.inactive, null));
    }

    private Card editLockedCard(Card card, EditCardDto dto) {
        if (card.getIsDeleted() || card.isReplacementPending()
                || (card.getStatus() == CardStatus.canceled
                    && dto.status() != null && dto.status() != card.getStatus())) {
            throw new ResourceLimitException(
                    409, "CARD_NOT_EDITABLE", "Canceled, deleted or replacing cards cannot be reactivated or changed");
        }

        if (dto.status() == null && dto.spendingLimits() == null) return card;
        updateStripeCard.execute(card.getCardHolder().getAccount().getConnectAccountId(),
                card.getStripeCardId(), dto.status(), dto.spendingLimits());

        audit.edited(card, dto.status(), dto.spendingLimits());
        if (dto.status() != null) {
            card.setStatus(dto.status());
        }

        if (dto.spendingLimits() != null) {
            card.setSpendingLimits(dto.spendingLimits());
        }

        return repo.save(card);
    }
}
