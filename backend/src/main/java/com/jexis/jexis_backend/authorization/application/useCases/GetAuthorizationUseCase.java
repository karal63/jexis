package com.jexis.jexis_backend.authorization.application.useCases;

import com.jexis.jexis_backend.authorization.application.dto.AuthorizationDetailsResponseDto;
import com.jexis.jexis_backend.authorization.domain.entities.Authorization;
import com.jexis.jexis_backend.authorization.domain.exceptions.AuthorizationNotFoundException;
import com.jexis.jexis_backend.authorization.infrastructure.AuthorizationRepository;
import com.jexis.jexis_backend.common.dtoHelpers.DtoHelper;
import com.jexis.jexis_backend.member.application.useCases.CanAccessUseCase;
import com.jexis.jexis_backend.transaction.infrastructure.TransactionRepository;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class GetAuthorizationUseCase {
    private final AuthorizationRepository authorizationRepository;
    private final TransactionRepository transactions;
    private final CanAccessUseCase canAccess;
    private final DtoHelper dtoHelper;

    public Authorization execute(UUID id) {
        return authorizationRepository.findById(id)
                .orElseThrow(AuthorizationNotFoundException::new);
    }

    @Transactional(readOnly = true)
    public AuthorizationDetailsResponseDto details(UUID id, UUID userId) {
        var authorization = execute(id);
        var wallet = authorization.getWallet();
        var card = authorization.getCard();
        boolean member = canAccess.execute(userId, wallet.getAccount().getId());
        boolean canFreeze = member && userId.equals(card.getUser().getId()) && authorization.canFreezeCard();
        return new AuthorizationDetailsResponseDto(dtoHelper.toAuthorizationDto(authorization),
                Boolean.FALSE.equals(authorization.getApproved()) ? authorization.getDeclineReason() : null,
                canFreeze, Boolean.TRUE.equals(card.getIsDeleted()), Boolean.TRUE.equals(wallet.getIsDeleted()),
                member ? transactions.findCaptureIds(id, wallet.getId(), card.getId()) : List.of());
    }
}
