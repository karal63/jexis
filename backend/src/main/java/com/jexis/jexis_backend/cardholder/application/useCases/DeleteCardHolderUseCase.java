package com.jexis.jexis_backend.cardholder.application.useCases;

import com.jexis.jexis_backend.audit.application.CardAudit;
import java.time.LocalDateTime;
import java.util.UUID;

import com.jexis.jexis_backend.cardholder.application.dto.EditCardHolderDto;
import com.jexis.jexis_backend.cardholder.domain.enums.CardHolderStatus;
import com.jexis.jexis_backend.stripe.application.useCases.UpdateStripeCardHolderUseCase;
import lombok.RequiredArgsConstructor;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.stereotype.Service;

import com.jexis.jexis_backend.cardholder.domain.entities.CardHolder;
import com.jexis.jexis_backend.cardholder.domain.exceptions.CardHolderNotFoundException;
import com.jexis.jexis_backend.cardholder.infrastructure.CardHolderRepository;

@Service
@RequiredArgsConstructor
public class DeleteCardHolderUseCase {
    private final CardHolderRepository repo;
    private final GetCardHolderUseCase getCardHolderUseCase;
    private final UpdateStripeCardHolderUseCase updateStripeCardHolderUseCase;
    private final CardAudit audit;

    @Transactional
    public void execute(UUID cardHolderId) {
        CardHolder cardHolder = getCardHolderUseCase.forUpdate(cardHolderId);

        EditCardHolderDto dto = EditCardHolderDto.withStatus(CardHolderStatus.inactive);
        updateStripeCardHolderUseCase.execute(cardHolder.getAccount().getConnectAccountId(), cardHolder.getStripeCardHolderId(), dto);

        audit.holderRemoved(cardHolder);
        cardHolder.setIsDeleted(true);
        cardHolder.setDeletedAt(LocalDateTime.now());

        repo.save(cardHolder);
    }
}
