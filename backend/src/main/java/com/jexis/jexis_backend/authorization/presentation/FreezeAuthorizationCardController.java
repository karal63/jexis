package com.jexis.jexis_backend.authorization.presentation;

import com.jexis.jexis_backend.auth.application.dto.AuthUser;
import com.jexis.jexis_backend.authorization.domain.exceptions.AuthorizationNotFoundException;
import com.jexis.jexis_backend.authorization.infrastructure.AuthorizationRepository;
import com.jexis.jexis_backend.card.application.useCases.EditCardUseCase;
import com.jexis.jexis_backend.card.domain.enums.CardStatus;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class FreezeAuthorizationCardController {
    private final AuthorizationRepository authorizations;
    private final EditCardUseCase editCard;

    public record FrozenCard(UUID id, CardStatus status) {}

    @PostMapping("/accounts/{accountId}/authorizations/{authorizationId}/freeze-card")
    @PreAuthorize("@accountAuthorization.canView(authentication.principal.id(), #accountId)")
    public FrozenCard freeze(@PathVariable UUID accountId, @PathVariable UUID authorizationId,
                             @AuthenticationPrincipal AuthUser user) {
        var authorization = authorizations.findById(authorizationId)
                .filter(row -> accountId.equals(row.getWallet().getAccount().getId())
                        && user.id().equals(row.getCard().getUser().getId())
                        && Boolean.TRUE.equals(row.getApproved()))
                .orElseThrow(AuthorizationNotFoundException::new);
        var card = editCard.freezeForCardholder(authorization.getCard().getId(), accountId, user.id());
        return new FrozenCard(card.getId(), card.getStatus());
    }
}
