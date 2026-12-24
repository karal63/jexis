package com.jexis.jexis_backend.auth.application.security;

import com.jexis.jexis_backend.auth.application.dto.AuthUser;
import com.jexis.jexis_backend.auth.application.dto.TokenPair;
import com.jexis.jexis_backend.auth.application.dto.SessionResponse;
import com.jexis.jexis_backend.auth.domain.entities.AuthSession;
import com.jexis.jexis_backend.auth.domain.exception.InvalidRtException;
import com.jexis.jexis_backend.auth.infrastructure.AuthSessionRepository;
import com.jexis.jexis_backend.auth.infrastructure.TwoFactorChallengeRepository;
import com.jexis.jexis_backend.auth.infrastructure.security.JwtUtil;
import com.jexis.jexis_backend.common.hashUtils.HashUtils;
import com.jexis.jexis_backend.user.domain.entities.User;
import com.jexis.jexis_backend.user.domain.enums.UserRole;
import com.jexis.jexis_backend.user.infrastructure.UserRepository;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class AuthSessionService {
    private final AuthSessionRepository repository;
    private final UserRepository users;
    private final JwtUtil jwt;
    private final TwoFactorChallengeRepository challenges;

    public record Rotation(User user, TokenPair tokens) {}

    @Transactional
    public TokenPair create(UUID userId) {
        return create(userId, null);
    }

    @Transactional
    public TokenPair create(UUID userId, String userAgent) {
        return create(userId, userAgent, LoginMethod.PASSWORD);
    }

    public enum LoginMethod { PASSWORD, TOTP, RECOVERY_CODE }

    @Transactional
    public TokenPair create(UUID userId, String userAgent, LoginMethod method) {
        SessionDevice device = SessionDevice.from(userAgent);
        User user = users.findForSessionUpdate(userId)
                .filter(candidate -> !candidate.isSuspended()).orElseThrow(InvalidRtException::new);
        UUID sessionId = UUID.randomUUID();
        TokenPair tokens = tokens(user, sessionId);
        AuthSession session = new AuthSession(sessionId, user, HashUtils.sha256(tokens.getRefreshToken()),
                jwt.extractClaimsRt(tokens.getRefreshToken()).getExpiration().toInstant());
        session.setTotpVerified(method == LoginMethod.TOTP);
        if (method == LoginMethod.RECOVERY_CODE) session.setRecoveryUntil(Instant.now().plusSeconds(600));
        session.setBrowser(device.browser());
        session.setOperatingSystem(device.os());
        session.setDeviceType(device.type());
        repository.save(session);
        return tokens;
    }

    // A replay must commit the revocation even though the caller receives an error.
    @Transactional(noRollbackFor = InvalidRtException.class)
    public Rotation rotate(String token, Claims claims) {
        UUID userId = claimId(claims, "id");
        UUID sessionId = claimId(claims, "sid");
        User user = users.findForSessionUpdate(userId)
                .filter(candidate -> !candidate.isSuspended()).orElseThrow(InvalidRtException::new);
        AuthSession session = repository.findActive(sessionId, userId, Instant.now())
                .orElseThrow(InvalidRtException::new);
        if (!session.getRefreshTokenHash().equals(HashUtils.sha256(token))) {
            // A previously issued token was reused: invalidate this device's whole session.
            session.setRevokedAt(Instant.now());
            throw new InvalidRtException();
        }
        TokenPair tokens = tokens(user, sessionId);
        session.setRefreshTokenHash(HashUtils.sha256(tokens.getRefreshToken()));
        session.setExpiresAt(jwt.extractClaimsRt(tokens.getRefreshToken()).getExpiration().toInstant());
        return new Rotation(user, tokens);
    }

    public Optional<AuthUser> authenticate(Claims claims, String userAgent, boolean foreground) {
        UUID userId = claimId(claims, "id");
        UUID sessionId = claimId(claims, "sid");
        Instant now = Instant.now();
        var rows = repository.findPrincipal(sessionId, userId, now);
        if (rows.isEmpty()) return Optional.empty();
        var user = rows.get(0);
        Instant cutoff = now.minusSeconds(5 * 60);
        if (foreground && (user.getLastActiveAt() == null || !user.getLastActiveAt().isAfter(cutoff))) {
            // Only pre-migration sessions need device detection here.
            SessionDevice device = SessionDevice.from(user.getLastActiveAt() == null ? userAgent : null);
            repository.recordActivity(sessionId, now, cutoff, device.browser(), device.os(), device.type());
        }
        List<UserRole> roles = rows.stream().map(AuthSessionRepository.PrincipalRow::getRole)
                .filter(java.util.Objects::nonNull).toList();
        return Optional.of(new AuthUser(user.getUserId(), user.getName(), user.getEmail(),
                user.getActivated(), roles, sessionId, user.getTotpVerified(), user.getEnrolled()));
    }

    @Transactional(readOnly = true)
    public List<SessionResponse> listActive(AuthUser user) {
        return repository.listActive(user.id(), user.sessionId(), Instant.now());
    }

    @Transactional
    public void logout(String refreshToken, String accessToken) {
        Claims claims;
        try {
            claims = jwt.extractClaimsRt(refreshToken);
        } catch (JwtException | IllegalArgumentException ex) {
            try {
                claims = jwt.extractClaimsAt(accessToken);
            } catch (JwtException | IllegalArgumentException invalidAccess) {
                return;
            }
        }
        UUID userId;
        UUID sessionId;
        try {
            userId = claimId(claims, "id");
            sessionId = claimId(claims, "sid");
        } catch (InvalidRtException ex) {
            return; // Legacy cookies are cleared by the controller too.
        }
        revokeSession(userId, sessionId);
    }

    @Transactional
    public boolean revokeSession(UUID userId, UUID sessionId) {
        if (users.findForSessionUpdate(userId).isEmpty()) return false;
        Instant now = Instant.now();
        var session = repository.findActive(sessionId, userId, now);
        session.ifPresent(active -> active.setRevokedAt(now));
        return session.isPresent();
    }

    @Transactional
    public void revokeAll(UUID userId) {
        // Use the same lock as login/refresh so no session escapes a concurrent revocation.
        users.findForSessionUpdate(userId).orElseThrow(InvalidRtException::new);
        challenges.deleteByUserId(userId);
        repository.revokeAll(userId, Instant.now());
    }

    private TokenPair tokens(User user, UUID sessionId) {
        return jwt.generateTokens(user.getId(), user.getFirstName(), user.getEmail(),
                user.getIsActivated(), user.getRoles(), sessionId);
    }

    private UUID claimId(Claims claims, String name) {
        try {
            return UUID.fromString(claims.get(name, String.class));
        } catch (IllegalArgumentException | NullPointerException | JwtException ex) {
            throw new InvalidRtException();
        }
    }
}
