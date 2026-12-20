package com.jexis.jexis_backend.cardholder.application.useCases;

import java.util.UUID;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import org.springframework.transaction.annotation.Propagation;

import lombok.RequiredArgsConstructor;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.stereotype.Service;

import com.jexis.jexis_backend.cardholder.domain.entities.CardHolder;
import com.jexis.jexis_backend.cardholder.domain.exceptions.CardHolderNotFoundException;
import com.jexis.jexis_backend.cardholder.infrastructure.CardHolderRepository;

@Service
@RequiredArgsConstructor
public class GetCardHolderUseCase {
    private final CardHolderRepository repo;
    private final EntityManager em;

    @Transactional(propagation = Propagation.MANDATORY)
    public CardHolder forUpdate(UUID id) {
        var holder = execute(id);
        em.refresh(holder, LockModeType.PESSIMISTIC_WRITE);
        if (holder.getIsDeleted()) throw new CardHolderNotFoundException();
        return holder;
    }

    public CardHolder execute(UUID id) {
        return repo.findByIdAndIsDeletedFalse(id).orElseThrow(CardHolderNotFoundException::new);
    }
}
