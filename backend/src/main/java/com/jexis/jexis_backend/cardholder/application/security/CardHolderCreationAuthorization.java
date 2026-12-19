package com.jexis.jexis_backend.cardholder.application.security;

import com.jexis.jexis_backend.audit.application.CardAudit;
import java.util.UUID;

import org.springframework.security.access.AccessDeniedException;
import lombok.RequiredArgsConstructor;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.stereotype.Component;

import com.jexis.jexis_backend.auth.infrastructure.security.JwtUtil;
import com.jexis.jexis_backend.card.domain.exceptions.UserIsNotMemberException;
import com.jexis.jexis_backend.member.application.useCases.CanAccessUseCase;

import io.jsonwebtoken.JwtException;

@Component
@RequiredArgsConstructor
public class CardHolderCreationAuthorization {
    private final CardHolderAuthorization authorization;
    private final CanAccessUseCase canAccess;
    private final JwtUtil jwt;
    private final CardAudit audit;

    @Transactional
    public String invite(UUID issuerId, UUID accountId, UUID userId) {
        if (!authorization.canCreate(issuerId, accountId)) {
            throw new AccessDeniedException("Cardholder management permission is required");
        }
        if (!canAccess.execute(userId, accountId)) {
            throw new UserIsNotMemberException();
        }
        String invitation = jwt.generateCardholderInvitation(accountId, userId, issuerId);
        audit.invited(accountId, userId);
        return invitation;
    }

    public void requireCanCreate(UUID actorId, UUID accountId, UUID userId, String invitation) {
        if (!actorId.equals(userId)) {
            throw new AccessDeniedException("The cardholder must accept their own terms");
        }
        if (invitation == null && authorization.canCreate(actorId, accountId)) {
            return;
        }
        if (!canAccess.execute(actorId, accountId)) {
            throw new AccessDeniedException("Account membership is required");
        }
        try {
            UUID issuerId = jwt.cardholderInvitationIssuer(invitation, accountId, userId);
            if (authorization.canCreate(issuerId, accountId)) {
                return;
            }
        } catch (JwtException | IllegalArgumentException ignored) {
            // A missing, invalid, or expired link grants no access.
        }
        throw new AccessDeniedException("A valid cardholder setup link is required");
    }
}
