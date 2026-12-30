package com.jexis.jexis_backend.auth;

import com.jexis.jexis_backend.account.domain.entities.Account;
import com.jexis.jexis_backend.authorization.domain.entities.Authorization;
import com.jexis.jexis_backend.authorization.domain.enums.AuthorizationStatus;
import com.jexis.jexis_backend.authorization.infrastructure.AuthorizationRepository;
import com.jexis.jexis_backend.card.domain.entities.Card;
import com.jexis.jexis_backend.card.domain.enums.CardStatus;
import com.jexis.jexis_backend.card.infrastructure.CardRepository;
import com.jexis.jexis_backend.cardholder.domain.entities.CardHolder;
import com.jexis.jexis_backend.cardholder.domain.enums.CardHolderStatus;
import com.jexis.jexis_backend.cardholder.infrastructure.CardHolderRepository;
import com.jexis.jexis_backend.wallet.domain.entities.Wallet;
import com.jexis.jexis_backend.wallet.infrastructure.WalletRepository;
import com.jexis.jexis_backend.audit.domain.AuditAction;
import com.jexis.jexis_backend.audit.domain.AuditLog;
import com.jexis.jexis_backend.audit.infrastructure.AuditLogRepository;
import com.jexis.jexis_backend.plan.domain.entities.Plan;
import com.jexis.jexis_backend.plan.domain.enums.PlanStatus;
import com.jexis.jexis_backend.plan.domain.entities.Price;
import com.jexis.jexis_backend.plan.infrastructure.PlanRepository;
import com.jexis.jexis_backend.entitlement.domain.entities.Entitlement;
import com.jexis.jexis_backend.entitlement.infrastructure.EntitlementRepository;
import com.jexis.jexis_backend.plan.domain.entities.PlanEntitlement;
import com.jexis.jexis_backend.plan.infrastructure.PlanEntitlementRepository;
import com.jexis.jexis_backend.plan.infrastructure.PriceRepository;
import com.jexis.jexis_backend.subscription.domain.entities.Subscription;
import com.jexis.jexis_backend.subscription.domain.enums.SubscriptionStatus;
import com.jexis.jexis_backend.subscription.infrastructure.SubscriptionRepository;
import com.jexis.jexis_backend.invoice.domain.entities.Invoice;
import com.jexis.jexis_backend.invoice.domain.enums.InvoiceStatus;
import com.jexis.jexis_backend.invoice.infrastructure.InvoiceRepository;
import com.jexis.jexis_backend.auth.application.dto.TokenPair;
import com.jexis.jexis_backend.auth.application.security.AuthSessionService;
import com.jexis.jexis_backend.auth.application.useCases.RefreshTokensUseCase;
import com.jexis.jexis_backend.auth.domain.entities.AuthSession;
import com.jexis.jexis_backend.auth.domain.exception.InvalidRtException;
import com.jexis.jexis_backend.auth.infrastructure.AuthSessionRepository;
import com.jexis.jexis_backend.auth.infrastructure.security.JwtUtil;
import com.jexis.jexis_backend.common.hashUtils.HashUtils;
import com.jexis.jexis_backend.invitation.domain.MemberInvitation;
import com.jexis.jexis_backend.invitation.infrastructure.InvitationRepository;
import com.jexis.jexis_backend.member.domain.entities.Member;
import com.jexis.jexis_backend.member.domain.enums.Role;
import com.jexis.jexis_backend.member.infrastructure.MemberRepository;
import com.stripe.net.RequestOptions;
import com.stripe.param.issuing.CardUpdateParams;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import com.jexis.jexis_backend.user.application.useCases.ChangePasswordUseCase;
import com.jexis.jexis_backend.user.application.useCases.DeleteUserUseCase;
import com.jexis.jexis_backend.user.domain.entities.User;
import com.jexis.jexis_backend.user.domain.enums.UserRole;
import com.jexis.jexis_backend.user.infrastructure.UserRepository;
import java.net.URI;
import java.net.http.*;
import java.time.Instant;
import java.time.LocalDateTime;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.DynamicPropertyRegistry;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.crypto.argon2.Argon2PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.verify;

@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:auth_sessions;MODE=PostgreSQL;NON_KEYWORDS=KEY,VALUE,INTERVAL;DB_CLOSE_DELAY=-1",
        "management.health.rabbit.enabled=false"})
class AuthSessionIntegrationTest {
    @Autowired AuthSessionService sessions;
    @Autowired AuthSessionRepository repository;
    @org.springframework.test.context.bean.override.mockito.MockitoSpyBean UserRepository users;
    @Autowired MemberRepository members;
    @Autowired InvitationRepository invitations;
    @org.springframework.test.context.bean.override.mockito.MockitoBean
    com.jexis.jexis_backend.stripe.application.useCases.RetrieveAccountByIdUseCase stripeAccount;
    @Autowired com.jexis.jexis_backend.account.infrastructure.AccountRepository accounts;
    @Autowired RefreshTokensUseCase refresh;
    @org.springframework.test.context.bean.override.mockito.MockitoSpyBean
    ChangePasswordUseCase changePassword;
    @Autowired DeleteUserUseCase deleteUser;
    @Autowired JwtUtil jwt;
    @Autowired org.springframework.transaction.PlatformTransactionManager transactionManager;
    @org.springframework.test.context.bean.override.mockito.MockitoBean
    com.jexis.jexis_backend.emailService.infrastructure.messaging.EmailProducer emailProducer;
    @Autowired com.jexis.jexis_backend.passwordResetToken.infrastructure.PasswordResetTokenRepository resetTokens;
    @Value("${local.server.port}") int port;

    @DynamicPropertySource
    static void optionalPostgres(DynamicPropertyRegistry properties) {
        String url = System.getenv("TEST_AUTH_DATABASE_URL");
        if (url == null) return;
        // Supply only a disposable database: this suite uses create-drop.
        properties.add("spring.datasource.url", () -> url);
        properties.add("spring.datasource.driver-class-name", () -> "org.postgresql.Driver");
        properties.add("spring.datasource.username", () -> System.getenv("TEST_AUTH_DATABASE_USERNAME"));
        properties.add("spring.datasource.password", () -> System.getenv().getOrDefault("TEST_AUTH_DATABASE_PASSWORD", ""));
    }

    private User user() {
        String unique = UUID.randomUUID().toString();
        return users.saveAndFlush(new User("Session", "Test", unique + "@example.com", unique,
                "unused-hash", null, List.of(UserRole.USER)));
    }

    private AuthSession stored(TokenPair pair) {
        UUID id = UUID.fromString(jwt.extractClaimsRt(pair.getRefreshToken()).get("sid", String.class));
        return repository.findById(id).orElseThrow();
    }

    private HttpResponse<String> request(String method, String path, String cookie, String body) throws Exception {
        return request(method, path, cookie, body, Map.of());
    }

    private HttpResponse<String> request(String method, String path, String cookie, String body,
            Map<String, String> headers) throws Exception {
        var builder = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api" + path));
        headers.forEach(builder::header);
        if (cookie != null) builder.header("Cookie", cookie);
        if (body != null) builder.header("Content-Type", "application/json");
        return HttpClient.newHttpClient().send(builder.method(method, body == null
                ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(body)).build(),
                HttpResponse.BodyHandlers.ofString());
    }

    private String cookie(TokenPair pair) { return "access_token=" + pair.getAccessToken(); }

    private static final String DESKTOP = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
            + "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
    private static final String MOBILE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) "
            + "AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

    @Test void foregroundActivityBackfillsLegacySessionsAndThrottlesWrites() throws Exception {
        var pair = sessions.create(user().getId());
        var legacy = stored(pair);
        legacy.setDeviceType(null);
        legacy.setLastActiveAt(null);
        repository.saveAndFlush(legacy);
        assertThat(request("GET", "/auth/me", cookie(pair), null,
                Map.of("X-Jexis-Activity", "background")).statusCode()).isEqualTo(200);
        assertThat(stored(pair).getLastActiveAt()).isNull();
        request("GET", "/auth/me", cookie(pair), null, Map.of("User-Agent", MOBILE));
        var active = stored(pair);
        assertThat(active.getLastActiveAt()).isNotNull();
        assertThat(active.getBrowser()).isEqualTo("Safari");
        assertThat(active.getOperatingSystem()).isEqualTo("iOS");
        assertThat(active.getDeviceType()).isEqualTo("MOBILE");
        request("GET", "/auth/me", cookie(pair), null);
        assertThat(stored(pair).getLastActiveAt()).isEqualTo(active.getLastActiveAt());
        active.setLastActiveAt(Instant.now().minusSeconds(301));
        repository.saveAndFlush(active);
        request("GET", "/auth/me", cookie(pair), null, Map.of("User-Agent", DESKTOP));
        assertThat(stored(pair).getLastActiveAt()).isAfter(active.getLastActiveAt());
        assertThat(stored(pair).getBrowser()).isEqualTo("Safari");
    }

    private HttpResponse<String> revoke(TokenPair actor, String suffix) throws Exception {
        return request("DELETE", "/me/sessions" + suffix, actor == null ? null : cookie(actor), null,
                Map.of("X-Jexis-Action", "revoke-session"));
    }

    @Test void listOnlyOwnActiveSessionsWithCurrentFirstAndNewestActivityNext() throws Exception {
        var user = user();
        var current = sessions.create(user.getId(), DESKTOP);
        var older = sessions.create(user.getId(), MOBILE);
        var newer = sessions.create(user.getId(), MOBILE);
        var expired = stored(sessions.create(user.getId()));
        expired.setExpiresAt(Instant.now().minusSeconds(1));
        repository.saveAndFlush(expired);
        var revoked = sessions.create(user.getId());
        sessions.logout(revoked.getRefreshToken(), null);
        sessions.create(user().getId());
        var previous = stored(older);
        previous.setLastActiveAt(Instant.now().minusSeconds(60));
        repository.saveAndFlush(previous);

        var response = request("GET", "/me/sessions", cookie(current), null);
        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.body()).doesNotContain("refreshToken", "userId", "expiresAt", "revokedAt", "Mozilla");
        var rows = new tools.jackson.databind.ObjectMapper().readTree(response.body());
        assertThat(rows.size()).isEqualTo(3);
        assertThat(rows.get(0).get("id").asString()).isEqualTo(stored(current).getId().toString());
        assertThat(rows.get(0).get("current").asBoolean()).isTrue();
        assertThat(rows.get(0).get("operatingSystem").asString()).isEqualTo("macOS");
        assertThat(rows.get(0).get("deviceType").asString()).isEqualTo("DESKTOP");
        assertThat(rows.get(1).get("current").asBoolean()).isFalse();
        assertThat(rows.get(1).get("id").asString()).isEqualTo(stored(newer).getId().toString());
        assertThat(rows.get(2).get("id").asString()).isEqualTo(previous.getId().toString());
    }

    @Test void sessionActionsRequireAuthenticationAndCustomHeader() throws Exception {
        assertThat(request("GET", "/me/sessions", null, null).statusCode()).isEqualTo(401);
        var pair = sessions.create(user().getId());
        for (String suffix : List.of("", "/" + stored(pair).getId())) {
            assertThat(revoke(null, suffix).statusCode()).isEqualTo(401);
            assertThat(request("DELETE", "/me/sessions" + suffix, cookie(pair), null).statusCode()).isEqualTo(403);
        }
        assertThat(stored(pair).getRevokedAt()).isNull();
    }

    @Test void revokeIsIdempotentAndScopedToTheCaller() throws Exception {
        var user = user();
        var caller = sessions.create(user.getId());
        var remote = sessions.create(user.getId());
        var foreign = sessions.create(user().getId());
        for (var target : List.of(foreign, remote, remote)) {
            var response = revoke(caller, "/" + stored(target).getId());
            assertThat(response.statusCode()).isEqualTo(204);
            assertThat(response.headers().allValues("Set-Cookie")).isEmpty();
        }
        assertThat(stored(foreign).getRevokedAt()).isNull();
        assertThat(request("GET", "/auth/me", cookie(remote), null).statusCode()).isEqualTo(401);
        assertThatThrownBy(() -> refresh.execute(remote.getRefreshToken())).isInstanceOf(InvalidRtException.class);
        assertThat(request("GET", "/auth/me", cookie(caller), null).statusCode()).isEqualTo(200);
        assertThat(revoke(caller, "/" + stored(caller).getId()).headers().allValues("Set-Cookie")).hasSize(2);
        assertThat(stored(caller).getRevokedAt()).isNotNull();
    }

    @Test void logoutEverywhereRevokesOnlyThisUserAndClearsBothCookies() throws Exception {
        var user = user();
        var caller = sessions.create(user.getId());
        var remote = sessions.create(user.getId());
        var foreign = sessions.create(user().getId());
        var response = revoke(caller, "");
        assertThat(response.statusCode()).isEqualTo(204);
        assertThat(response.headers().allValues("Set-Cookie")).hasSize(2)
                .allSatisfy(value -> assertThat(value).contains("Max-Age=0", "HttpOnly", "Secure", "SameSite=Strict"));
        for (var pair : List.of(caller, remote)) {
            assertThat(request("GET", "/auth/me", cookie(pair), null).statusCode()).isEqualTo(401);
            assertThatThrownBy(() -> refresh.execute(pair.getRefreshToken())).isInstanceOf(InvalidRtException.class);
        }
        assertThat(request("GET", "/auth/me", cookie(foreign), null).statusCode()).isEqualTo(200);
    }

    @Test void concurrentRotationCannotEscapeRevocation() throws Exception {
        var user = user();
        var caller = sessions.create(user.getId());
        var remote = sessions.create(user.getId());
        String target = "/" + stored(remote).getId();
        var start = new CyclicBarrier(2);
        var executor = Executors.newFixedThreadPool(2);
        try {
            var rotation = executor.submit(() -> {
                start.await(5, TimeUnit.SECONDS);
                try {
                    return refresh.execute(remote.getRefreshToken()).tokens();
                } catch (InvalidRtException revokedFirst) {
                    return remote;
                }
            });
            var delete = executor.submit(() -> {
                start.await(5, TimeUnit.SECONDS);
                return revoke(caller, target).statusCode();
            });
            assertThat(delete.get(10, TimeUnit.SECONDS)).isEqualTo(204);
            var pair = rotation.get(10, TimeUnit.SECONDS);
            assertThat(request("GET", "/auth/me", cookie(pair), null).statusCode()).isEqualTo(401);
            assertThatThrownBy(() -> refresh.execute(pair.getRefreshToken())).isInstanceOf(InvalidRtException.class);
        } finally { executor.shutdownNow(); }
    }

    @Test void currentUserRequiresSessionAndReturnsProfile() throws Exception {
        assertThat(request("GET", "/auth/me", null, null).statusCode()).isEqualTo(401);
        User user = user();
        TokenPair pair = sessions.create(user.getId());
        var response = request("GET", "/auth/me", cookie(pair), null);
        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.body()).contains(user.getId().toString(), user.getEmail());
        sessions.logout(pair.getRefreshToken(), pair.getAccessToken());
        assertThat(request("GET", "/auth/me", cookie(pair), null).statusCode()).isEqualTo(401);
    }

    @Test void userCanUpdatePersonalInfoAndClearPhoneNumber() throws Exception {
        User user = user();
        TokenPair pair = sessions.create(user.getId());
        var response = request("PATCH", "/users/" + user.getId() + "/edit", cookie(pair),
                "{\"firstName\":\"Alex\",\"lastName\":\"Taylor\",\"phoneNumber\":null}");
        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.body()).contains("\"firstName\":\"Alex\"", "\"lastName\":\"Taylor\"", "\"phoneNumber\":null");
        User updated = users.findById(user.getId()).orElseThrow();
        assertThat(updated.getFirstName()).isEqualTo("Alex");
        assertThat(updated.getLastName()).isEqualTo("Taylor");
        assertThat(updated.getPhoneNumber()).isNull();
        assertThat(request("GET", "/auth/me", cookie(pair), null).body()).contains("\"firstName\":\"Alex\"");
    }

    @Test void profileValidationPreservesPatchSemantics() throws Exception {
        User user = user();
        TokenPair pair = sessions.create(user.getId());
        String path = "/users/" + user.getId() + "/edit";
        assertThat(request("PATCH", path, cookie(pair), "{\"firstName\":\"  Alex  \",\"phoneNumber\":\"+48 (512) 345-678\"}").statusCode()).isEqualTo(200);
        assertThat(users.findById(user.getId()).orElseThrow().getPhoneNumber()).isEqualTo("+48512345678");
        assertThat(request("PATCH", path, cookie(pair), "{\"firstName\":null}").statusCode()).isEqualTo(200);
        assertThat(users.findById(user.getId()).orElseThrow().getFirstName()).isEqualTo("Alex");
        assertThat(users.findById(user.getId()).orElseThrow().getPhoneNumber()).isEqualTo("+48512345678");
        for (String body : List.of("{\"firstName\":\"   \"}", "{\"phoneNumber\":\"---\"}", "{\"phoneNumber\":\"512345678\"}", "{\"phoneNumber\":\"" + "1".repeat(65) + "\"}")) {
            assertThat(request("PATCH", path, cookie(pair), body).statusCode()).isEqualTo(400);
        }
        assertThat(request("PATCH", path, cookie(pair), "{\"phoneNumber\":\"  \"}").statusCode()).isEqualTo(200);
        assertThat(users.findById(user.getId()).orElseThrow().getPhoneNumber()).isNull();
    }

    @Test void concurrentPhoneClaimsReturnOneSuccessAndOneConflict() throws Exception {
        org.junit.jupiter.api.Assumptions.assumeTrue(System.getenv("TEST_AUTH_DATABASE_URL") != null,
                "PostgreSQL is required to verify the production constraint name");
        User first = user();
        User second = user();
        TokenPair firstSession = sessions.create(first.getId());
        TokenPair secondSession = sessions.create(second.getId());
        var checked = new CountDownLatch(2);
        org.mockito.Mockito.doAnswer(invocation -> {
            checked.countDown();
            if (!checked.await(10, TimeUnit.SECONDS)) throw new AssertionError("Phone checks did not overlap");
            return false;
        }).when(users).existsByPhoneNumberAndIdNot(org.mockito.ArgumentMatchers.eq("+16502530000"), org.mockito.ArgumentMatchers.any(UUID.class));
        var executor = Executors.newFixedThreadPool(2);
        try {
            var one = executor.submit(() -> request("PATCH", "/users/" + first.getId() + "/edit", cookie(firstSession), "{\"phoneNumber\":\"+1 (650) 253-0000\"}"));
            var two = executor.submit(() -> request("PATCH", "/users/" + second.getId() + "/edit", cookie(secondSession), "{\"phoneNumber\":\"+16502530000\"}"));
            var responses = List.of(one.get(20, TimeUnit.SECONDS), two.get(20, TimeUnit.SECONDS));
            assertThat(responses.stream().map(HttpResponse::statusCode).toList()).containsExactlyInAnyOrder(200, 409);
            assertThat(responses.stream().filter(response -> response.statusCode() == 409).findFirst().orElseThrow().body()).contains("PHONE_NUMBER_EXISTS");
        } finally { executor.shutdownNow(); }
    }

    @Test void passwordChangeLinkAlwaysGoesToSignedInUser() throws Exception {
        User user = user();
        TokenPair pair = sessions.create(user.getId());
        var response = request("POST", "/users/change-password", cookie(pair),
                "{\"email\":\"someone-else@example.com\"}");
        assertThat(response.statusCode()).isEqualTo(200);
        verify(emailProducer).sendEmailTask(argThat(task -> user.getEmail().equals(task.getTo())));
    }

    @Test void refreshRotatesUniqueTokensAndStoresOnlyTheirHash() {
        User user = user();
        TokenPair initial = sessions.create(user.getId());
        TokenPair rotated = refresh.execute(initial.getRefreshToken()).tokens();
        assertThat(rotated.getRefreshToken()).isNotEqualTo(initial.getRefreshToken());
        assertThat(rotated.getAccessToken()).isNotEqualTo(initial.getAccessToken());
        assertThat(stored(rotated).getRefreshTokenHash()).isEqualTo(HashUtils.sha256(rotated.getRefreshToken()))
                .isNotEqualTo(rotated.getRefreshToken());
        assertThat(refresh.execute(rotated.getRefreshToken()).tokens().getRefreshToken()).isNotBlank();
    }

    @Test void replayRevokesTheRotatedSessionButNotOtherDevices() throws Exception {
        User user = user();
        TokenPair initial = sessions.create(user.getId());
        TokenPair otherDevice = sessions.create(user.getId());
        TokenPair rotated = refresh.execute(initial.getRefreshToken()).tokens();
        assertThatThrownBy(() -> refresh.execute(initial.getRefreshToken())).isInstanceOf(InvalidRtException.class);
        assertThat(stored(rotated).getRevokedAt()).isNotNull();
        assertThatThrownBy(() -> refresh.execute(rotated.getRefreshToken())).isInstanceOf(InvalidRtException.class);
        assertThat(request("GET", "/accounts/me", cookie(rotated), null).statusCode()).isEqualTo(401);
        assertThat(request("GET", "/accounts/me", cookie(otherDevice), null).statusCode()).isEqualTo(200);
    }

    @Test void concurrentRefreshCannotIssueTwoUsableSuccessors() throws Exception {
        TokenPair initial = sessions.create(user().getId());
        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        Callable<Boolean> attempt = () -> {
            ready.countDown();
            if (!start.await(5, TimeUnit.SECONDS)) throw new AssertionError("Refresh barrier timed out");
            int status = request("POST", "/auth/refresh", cookie(initial)
                    + "; refresh_token=" + initial.getRefreshToken(), null).statusCode();
            assertThat(status).isIn(200, 401);
            return status == 200;
        };
        try {
            Future<Boolean> first = executor.submit(attempt);
            Future<Boolean> second = executor.submit(attempt);
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            start.countDown();
            assertThat(List.of(first.get(10, TimeUnit.SECONDS), second.get(10, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(true, false);
            assertThat(stored(initial).getRevokedAt()).isNotNull();
        } finally { executor.shutdownNow(); }
    }

    @Test void logoutRevokesBothTokensAndClearsCookies() throws Exception {
        TokenPair pair = sessions.create(user().getId());
        var response = request("POST", "/auth/logout", cookie(pair) + "; refresh_token=" + pair.getRefreshToken(), null);
        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.headers().allValues("Set-Cookie")).hasSize(2)
                .allSatisfy(value -> assertThat(value).contains("Max-Age=0", "HttpOnly"));
        assertThat(request("GET", "/accounts/me", cookie(pair), null).statusCode()).isEqualTo(401);
        assertThatThrownBy(() -> refresh.execute(pair.getRefreshToken())).isInstanceOf(InvalidRtException.class);
    }

    @Test void logoutCanUseAccessTokenWhenRefreshCookieIsMissing() throws Exception {
        TokenPair pair = sessions.create(user().getId());
        assertThat(request("GET", "/auth/logout", cookie(pair), null).statusCode()).isEqualTo(200);
        assertThat(stored(pair).getRevokedAt()).isNotNull();
        assertThat(request("POST", "/auth/logout", null, null).statusCode()).isEqualTo(200);
    }

    @Test void passwordChangeRevokesEveryDeviceImmediately() throws Exception {
        User user = user();
        TokenPair first = sessions.create(user.getId());
        TokenPair second = sessions.create(user.getId());
        changePassword.execute(user.getId(), "new-password-123");
        for (TokenPair pair : List.of(first, second)) {
            assertThatThrownBy(() -> refresh.execute(pair.getRefreshToken())).isInstanceOf(InvalidRtException.class);
            assertThat(request("GET", "/accounts/me", cookie(pair), null).statusCode()).isEqualTo(401);
        }
    }

    @Test void failedPasswordTransactionDoesNotLeaveSessionsRevoked() {
        User user = user();
        TokenPair pair = sessions.create(user.getId());
        var transaction = new org.springframework.transaction.support.TransactionTemplate(transactionManager);
        assertThatThrownBy(() -> transaction.executeWithoutResult(status -> {
            changePassword.execute(user.getId(), "new-password-123");
            throw new IllegalStateException("simulated failure before commit");
        })).isInstanceOf(IllegalStateException.class);
        assertThat(users.findById(user.getId()).orElseThrow().getPassword()).isEqualTo("unused-hash");
        assertThat(stored(pair).getRevokedAt()).isNull();
        assertThat(refresh.execute(pair.getRefreshToken()).tokens().getRefreshToken()).isNotBlank();
    }

    @Test void passwordResetRevokesSessionsThroughThePublicEndpoint() throws Exception {
        User user = user();
        TokenPair pair = sessions.create(user.getId());
        String token = UUID.randomUUID().toString();
        resetTokens.saveAndFlush(new com.jexis.jexis_backend.passwordResetToken.domain.entities.PasswordResetToken(
                user, HashUtils.sha256(token), LocalDateTime.now().plusMinutes(30), LocalDateTime.now()));
        var response = request("POST", "/users/reset-password/confirm", null,
                "{\"token\":\"" + token + "\",\"password\":\"new-password-123\"}");
        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(stored(pair).getRevokedAt()).isNotNull();
        assertThatThrownBy(() -> refresh.execute(pair.getRefreshToken())).isInstanceOf(InvalidRtException.class);
        assertThat(request("GET", "/accounts/me", cookie(pair), null).statusCode()).isEqualTo(401);
    }

    private String accessCookie(HttpResponse<String> response) {
        assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
        return response.headers().allValues("Set-Cookie").stream()
                .filter(c -> c.startsWith("access_token=")).findFirst().orElseThrow().split(";")[0];
    }

    @Autowired
    @org.springframework.beans.factory.annotation.Qualifier("requestMappingHandlerMapping")
    org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping mappings;

    @Test void adminRoutesRequireExplicitPermissionAndDenyUnverifiedReads() throws Exception {
        var actor = user();
        actor.setIsActivated(true);
        actor.setRoles(List.of(UserRole.ADMIN, UserRole.ACCESS_MANAGER, UserRole.SUPPORT));
        users.saveAndFlush(actor);
        String unverified = cookie(sessions.create(actor.getId()));
        int reads = 0;
        for (var entry : mappings.getHandlerMethods().entrySet()) {
            for (String path : entry.getKey().getPatternValues()) {
                if (!path.startsWith("/admin/")) continue;
                var policy = entry.getValue().getMethodAnnotation(
                        org.springframework.security.access.prepost.PreAuthorize.class);
                assertThat(policy).as(path).isNotNull();
                assertThat(policy.value()).as(path).startsWith("@adminAuthorization.");
                if (entry.getKey().getMethodsCondition().getMethods()
                        .contains(org.springframework.web.bind.annotation.RequestMethod.GET)) {
                    String url = path.replaceAll("\\{[^}]+}", UUID.randomUUID().toString());
                    var response = request("GET", url, unverified, null);
                    assertThat(response.statusCode()).as(path + " " + response.body()).isEqualTo(403);
                    assertThat(response.body()).as(path).contains("ADMIN_2FA_SETUP_REQUIRED");
                    reads++;
                }
            }
        }
        assertThat(reads).isGreaterThan(10);
    }

    @Test void adminStaffCreationIsRestrictedToTheRoster() throws Exception {
        var e = enroll();
        var actor = e.user();
        actor.setIsActivated(true);
        actor.setRoles(List.of(UserRole.ADMIN));
        users.saveAndFlush(actor);
        var verified = accessCookie(mfa(beginLogin(actor), "/auth/2fa/verify",
                Map.of("method", "TOTP", "code", otp(e.secret(), 1))));
        var email = UUID.randomUUID() + "@example.org";
        var body = json.writeValueAsString(Map.of("firstName", "New", "lastName", "Operator",
                "email", email, "password", PASSWORD, "roles", List.of("ADMIN")));
        var response = request("POST", "/admin/users/create", verified, body);
        assertThat(response.statusCode()).as(response.body()).isEqualTo(403);
        assertThat(response.body()).doesNotContain("STEP_UP_REQUIRED");
        assertThat(users.findByEmail(email)).isEmpty();
        var id = UUID.fromString(response.headers().firstValue("X-Request-Id").orElseThrow());
        var event = jdbc.queryForMap("SELECT * FROM admin_audit_events WHERE request_id = ?", id);
        assertThat(event.get("action")).isEqualTo("admin.staff.manage");
        assertThat(event.get("outcome")).isEqualTo("DENIED");
        assertThat(event.toString()).doesNotContain(PASSWORD, email);
    }

    @Test void adminAccessRequiresActivationEnrollmentAndAuthenticatorLogin() throws Exception {
        User user = user();
        var passwordOnly = cookie(sessions.create(user.getId()));
        for (var role : UserRole.values()) {
            user.setRoles(List.of(role));
            users.saveAndFlush(user);
            assertThat(request("GET", "/admin/permissions", passwordOnly, null).statusCode()).isEqualTo(403);
        }
        user.setRoles(List.of(UserRole.ADMIN));
        user.setIsActivated(true);
        users.saveAndFlush(user);
        assertThat(request("GET", "/admin/permissions", passwordOnly, null).body()).contains("ADMIN_2FA_SETUP_REQUIRED");
        assertThat(request("GET", "/me/2fa", passwordOnly, null).statusCode()).isEqualTo(200);

        var e = enroll();
        var operator = e.user();
        operator.setRoles(List.of(UserRole.ADMIN, UserRole.USER));
        operator.setIsActivated(true);
        users.saveAndFlush(operator);
        var recovered = accessCookie(mfa(beginLogin(operator), "/auth/2fa/verify",
                Map.of("method", "RECOVERY_CODE", "code", e.backup())));
        for (var unverified : List.of(e.cookie(), recovered)) {
            assertThat(request("GET", "/admin/users", unverified, null).statusCode()).isEqualTo(403);
            assertThat(request("GET", "/admin/permissions", unverified, null).body()).contains("ADMIN_2FA_LOGIN_REQUIRED");
        }
        var verified = accessCookie(mfa(beginLogin(operator), "/auth/2fa/verify",
                Map.of("method", "TOTP", "code", otp(e.secret(), 1))));
        var permissions = request("GET", "/admin/permissions", verified, null);
        assertThat(permissions.statusCode()).as(permissions.body()).isEqualTo(200);
        assertThat(permissions.body()).contains("admin.console.access", "admin.users.read");
        assertThat(request("GET", "/admin/users", verified, null).statusCode()).isEqualTo(200);
        operator.setIsActivated(false);
        users.saveAndFlush(operator);
        assertThat(request("GET", "/admin/users", verified, null).statusCode()).isEqualTo(403);
        operator.setIsActivated(true);
        operator.setRoles(List.of(UserRole.MODERATOR));
        users.saveAndFlush(operator);
        assertThat(request("GET", "/admin/permissions", verified, null).statusCode()).isEqualTo(403);
        assertThat(request("GET", "/admin/users", verified, null).statusCode()).isEqualTo(403);
    }

    @Autowired org.springframework.jdbc.core.JdbcTemplate jdbc;

    @Test void adminAuditRecordsReadDeniedAndRolledBackChangeWithoutPayloads() throws Exception {
        var e = enroll();
        var actor = e.user();
        actor.setIsActivated(true);
        actor.setRoles(List.of(UserRole.ADMIN));
        users.saveAndFlush(actor);
        var target = user();
        var url = "/users/" + target.getId() + "/edit";
        var denied = request("PATCH", url, e.cookie(), "{\"firstName\":\"Forbidden\"}");
        assertThat(denied.statusCode()).isEqualTo(403);
        var verified = accessCookie(mfa(beginLogin(actor), "/auth/2fa/verify",
                Map.of("method", "TOTP", "code", otp(e.secret(), 1))));
        var read = request("GET", "/admin/users/" + target.getId(), verified, null);
        assertThat(read.statusCode()).as(read.body()).isEqualTo(200);
        var edit = request("PATCH", url, verified, "{\"lastName\":\"Updated\"}");
        assertThat(edit.statusCode()).as(edit.body()).isEqualTo(200);
        assertThat(edit.body()).contains("Updated").doesNotContain(target.getEmail(), target.getPhoneNumber());
        var self = request("PATCH", url, cookie(sessions.create(target.getId())), "{\"lastName\":\"Restored\"}");
        assertThat(self.statusCode()).as(self.body()).isEqualTo(200);
        assertThat(self.body()).contains(target.getEmail(), target.getPhoneNumber());
        assertThat(self.headers().firstValue("X-Request-Id")).isEmpty();
        var failed = request("PATCH", url, verified, "{\"firstName\":\"Private\",\"lastName\":\" \"}");
        assertThat(failed.statusCode()).as(failed.body()).isEqualTo(400);
        assertThat(users.findById(target.getId()).orElseThrow().getFirstName()).isEqualTo("Session");
        var search = request("GET", "/admin/users?search=privateSearch", verified, null);
        assertThat(search.statusCode()).isEqualTo(200);
        for (var entry : Map.of(denied, "DENIED", read, "SUCCESS", failed, "FAILED", search, "SUCCESS").entrySet()) {
            var id = UUID.fromString(entry.getKey().headers().firstValue("X-Request-Id").orElseThrow());
            var event = jdbc.queryForMap("SELECT * FROM admin_audit_events WHERE request_id = ? AND actor_id = ?",
                    id, actor.getId());
            assertThat(event.get("outcome")).isEqualTo(entry.getValue());
            if (entry.getKey() != search) assertThat(event.get("target_id")).isEqualTo(target.getId());
            assertThat(event.toString()).doesNotContain("privateSearch", "Private", target.getEmail(), e.secret());
        }
    }

    private static final String REASON = "{\"reason\":\"SECURITY_INCIDENT\"}";

    private String actionAdmin(Enrollment enrollment) {
        var actor = enrollment.user();
        actor.setIsActivated(true);
        actor.setRoles(List.of(UserRole.ADMIN));
        users.saveAndFlush(actor);
        return cookie(sessions.create(actor.getId(), null, AuthSessionService.LoginMethod.TOTP));
    }

    private Map<String, String> actionProof(String path, String admin, Enrollment enrollment) throws Exception {
        return actionProof("POST", path, admin, enrollment, REASON);
    }

    private Map<String, String> actionProof(String method, String path, String admin, Enrollment enrollment,
                                             String body) throws Exception {
        var prompt = request(method, path, admin, body);
        assertThat(prompt.statusCode()).as(prompt.body()).isEqualTo(403);
        assertThat(prompt.body()).contains("STEP_UP_REQUIRED", "ADMIN_ACTION");
        var grant = mfa(admin, "/me/2fa/step-up", Map.of(
                "challengeId", json.readTree(prompt.body()).get("challengeId").asString(),
                "password", PASSWORD, "code", otp(enrollment.secret(), 1)));
        assertThat(grant.statusCode()).as(grant.body()).isEqualTo(200);
        return Map.of("X-Jexis-Proof", json.readTree(grant.body()).get("proof").asString());
    }

    private String staffSession(Enrollment e, UserRole... roles) {
        var user = e.user();
        user.setIsActivated(true);
        user.setRoles(List.of(roles));
        users.saveAndFlush(user);
        return cookie(sessions.create(user.getId(), null, AuthSessionService.LoginMethod.TOTP));
    }

    private String openTicket(String customer) throws Exception {
        var created = request("POST", "/support/tickets", customer,
                """
                {"category":"PAYMENTS","subject":"Private transfer","message":"Missing payment"}
                """);
        assertThat(created.statusCode()).as(created.body()).isEqualTo(201);
        return json.readTree(created.body()).get("id").asString();
    }

    @Test void supportQueueProtectsPrivateTextAndSerializesCompetingClaims() throws Exception {
        String customer = cookie(sessions.create(user().getId()));
        String first = staffSession(enroll(), UserRole.SUPPORT);
        String second = staffSession(enroll(), UserRole.SUPPORT);
        String id = openTicket(customer);
        String path = "/admin/tickets/" + id;
        assertThat(request("GET", "/admin/tickets", customer, null).statusCode()).isEqualTo(403);
        assertThat(request("GET", path, first, null).statusCode()).isEqualTo(404);
        assertThat(request("GET", "/support/tickets/" + id, first, null).statusCode()).isEqualTo(404);
        assertThat(request("POST", "/support/tickets/" + id + "/replies", first,
                "{\"message\":\"intrusion\"}").statusCode()).isEqualTo(404);
        var search = Map.of("X-Jexis-Search", "%23" + id.substring(0, 8).toUpperCase());
        var summary = request("GET", "/admin/tickets?category=PAYMENTS&status=OPEN", first, null, search);
        assertThat(summary.body()).contains(id, "\"total\":1").doesNotContain("Private", "Missing", "requester");
        assertThat(request("GET", "/admin/tickets", first, null, Map.of("X-Jexis-Search", "Private")).body())
                .contains("\"total\":0");
        var start = new CyclicBarrier(2);
        var claims = List.of(first, second).stream().map(agent -> CompletableFuture.supplyAsync(() -> {
            try {
                start.await(5, TimeUnit.SECONDS);
                return request("POST", path + "/claim", agent, null).statusCode();
            } catch (Exception failure) { throw new CompletionException(failure); }
        })).toList();
        assertThat(claims.stream().map(CompletableFuture::join).toList()).containsExactlyInAnyOrder(200, 409);
        String winner = claims.get(0).join() == 200 ? first : second;
        String other = winner.equals(first) ? second : first;
        assertThat(request("GET", "/admin/tickets?queue=MINE", other, null, search).body()).contains("\"total\":0");
        assertThat(request("GET", path, winner, null).body()).contains("Private transfer", "Missing payment", "IN_PROGRESS");
        assertThat(request("POST", path + "/return", winner, "{\"revision\":2}").statusCode()).isEqualTo(200);
        assertThat(request("POST", path + "/claim", other, null).statusCode()).isEqualTo(200);
        assertThat(request("GET", path, winner, null).statusCode()).isEqualTo(404);
        assertThat(request("POST", path + "/replies", winner, "{\"revision\":4,\"message\":\"stale\"}")
                .statusCode()).isEqualTo(404);
        assertThat(request("PATCH", path + "/status", winner, "{\"revision\":4,\"status\":\"RESOLVED\"}")
                .statusCode()).isEqualTo(404);
        assertThat(request("GET", path, other, null).body()).contains("RETURNED").doesNotContain("stale");
    }

    @Test void supportConversationNotifiesBothSidesAndRequeuesOnAccessLoss() throws Exception {
        var agent = enroll();
        var support = staffSession(agent, UserRole.SUPPORT);
        var customer = cookie(sessions.create(user().getId()));
        String id = openTicket(customer);
        String path = "/admin/tickets/" + id;
        String personal = "/support/tickets/" + id;
        assertThat(request("POST", path + "/claim", support, null).statusCode()).isEqualTo(200);
        assertThat(request("POST", path + "/replies", support, "{\"revision\":2,\"message\":\"Checking\"}")
                .statusCode()).isEqualTo(200);
        assertThat(request("GET", personal, customer, null).body()).contains("WAITING_FOR_CUSTOMER", "Checking");
        assertThat(request("PATCH", personal + "/read", customer, "{\"revision\":2}").statusCode()).isEqualTo(200);
        assertThat(request("GET", "/support/tickets/alerts", customer, null).body()).contains("\"unread\":1");
        assertThat(request("GET", "/support/tickets?unread=true", customer, null).body()).contains(id);
        assertThat(request("PATCH", personal + "/read", customer, "{\"revision\":3}").statusCode()).isEqualTo(200);
        assertThat(request("GET", "/support/tickets/alerts", customer, null).body()).contains("\"unread\":0");
        assertThat(request("GET", "/support/tickets?unread=true", customer, null).body()).doesNotContain(id);
        assertThat(request("POST", personal + "/replies", customer, "{\"message\":\"  \"}").statusCode()).isEqualTo(400);
        assertThat(request("POST", personal + "/replies", customer, "{\"message\":\"Received\"}").statusCode()).isEqualTo(200);
        assertThat(request("GET", "/admin/tickets/alerts", support, null).body()).contains("\"unread\":1");
        assertThat(request("GET", "/admin/tickets?queue=MINE&status=IN_PROGRESS", support, null,
                Map.of("X-Jexis-Search", "transfer")).body()).contains(id, "Private transfer");
        assertThat(request("PATCH", path + "/read", support, "{\"revision\":4}").statusCode()).isEqualTo(200);
        assertThat(request("GET", "/admin/tickets/alerts", support, null).body()).contains("\"unread\":0");
        assertThat(request("PATCH", path + "/status", support, "{\"revision\":3,\"status\":\"RESOLVED\"}")
                .statusCode()).isEqualTo(409);
        assertThat(request("PATCH", path + "/status", support, "{\"revision\":4,\"status\":\"RESOLVED\"}")
                .statusCode()).isEqualTo(200);
        assertThat(request("POST", personal + "/replies", customer, "{\"message\":\"Another question\"}")
                .statusCode()).isEqualTo(200);
        assertThat(request("GET", path, support, null).body()).contains("REOPENED", "Received", "Another question");
        var manager = enroll();
        var token = staffSession(manager, UserRole.ACCESS_MANAGER);
        var url = "/admin/staff/" + agent.user().getId() + "/roles";
        var body = json.writeValueAsString(Map.of("revision", 0, "roles", List.of(), "reason", "OFFBOARDING"));
        assertThat(request("PUT", url, token, body, actionProof("PUT", url, token, manager, body)).statusCode()).isEqualTo(200);
        var replacement = staffSession(enroll(), UserRole.SUPPORT);
        assertThat(request("POST", path + "/claim", replacement, null).statusCode()).isEqualTo(200);
        assertThat(request("GET", path, replacement, null).body()).contains("Another question", "RETURNED");
    }

    @Test void supportCannotSelfAssignAndDisablingMfaReturnsWork() throws Exception {
        var agent = enroll();
        var support = staffSession(agent, UserRole.SUPPORT);
        var own = openTicket(support);
        assertThat(request("GET", "/admin/tickets", support, null, Map.of("X-Jexis-Search", own)).body())
                .contains("\"total\":0");
        assertThat(request("POST", "/admin/tickets/" + own + "/claim", support, null).statusCode()).isEqualTo(404);
        var customer = cookie(sessions.create(user().getId()));
        var path = "/admin/tickets/" + openTicket(customer);
        assertThat(request("POST", path + "/claim", support, null).statusCode()).isEqualTo(200);
        assertThat(request("PATCH", path + "/status", support, "{\"revision\":2,\"status\":\"REOPENED\"}")
                .statusCode()).isEqualTo(409);
        assertThat(mfa(support, "/me/2fa/disable", Map.of("password", PASSWORD, "code", otp(agent.secret(), 1)))
                .statusCode()).isEqualTo(200);
        assertThat(request("GET", path, support, null).statusCode()).isEqualTo(403);
        var replacement = staffSession(enroll(), UserRole.SUPPORT);
        assertThat(request("POST", path + "/claim", replacement, null).statusCode()).isEqualTo(200);
    }

    @Test void adminStaffRosterGrantsAndRevokesOnlyStaffRoles() throws Exception {
        var manager = enroll();
        var token = staffSession(manager, UserRole.ACCESS_MANAGER);
        var target = user();
        target.setIsActivated(true);
        target.setRoles(List.of(UserRole.USER, UserRole.MODERATOR));
        users.saveAndFlush(target);
        var pair = sessions.create(target.getId());
        var path = "/admin/staff/" + target.getId();
        assertThat(request("GET", "/admin/users", token, null).statusCode()).isEqualTo(403);
        assertThat(request("GET", "/admin/staff/roles", token, null).body()).contains("SUPPORT", "admin.staff.manage");
        assertThat(request("GET", path, token, null).statusCode()).isEqualTo(404);
        var candidate = request("GET", "/admin/staff/candidate", token, null, Map.of("X-Jexis-Search", target.getPublicId()));
        assertThat(candidate.body()).contains(target.getPublicId()).doesNotContain(target.getEmail());
        var body = json.writeValueAsString(Map.of("revision", 0, "roles", List.of("SUPPORT", "OPERATIONS"),
                "reason", "ONBOARDING"));
        var url = path + "/roles";
        var proof = actionProof("PUT", url, token, manager, body);
        var result = request("PUT", url, token, body, proof);
        assertThat(result.statusCode()).as(result.body()).isEqualTo(200);
        var requestId = UUID.fromString(result.headers().firstValue("X-Request-Id").orElseThrow());
        assertThat(jdbc.queryForObject("""
                select count(*) from admin_staff_changes c join admin_audit_events a on c.id = a.request_id
                where c.id = ? and a.outcome = 'SUCCESS' and a.operator_reason = c.reason and a.target_id = c.target_id
                """, Long.class, requestId)).isEqualTo(1);
        assertThat(stored(pair).getRevokedAt()).isNotNull();
        assertThat(request("GET", "/admin/staff?role=SUPPORT", token, null).body()).contains(target.getPublicId());
        assertThat(request("GET", path, token, null).body()).contains("admin.operations.read", "SUPPORT");
        var second = enroll();
        var other = staffSession(second, UserRole.ACCESS_MANAGER);
        var remove = json.writeValueAsString(Map.of("revision", 1, "roles", List.of(), "reason", "OFFBOARDING"));
        var removed = request("PUT", url, other, remove, actionProof("PUT", url, other, second, remove));
        assertThat(removed.statusCode()).as(removed.body()).isEqualTo(200);
        assertThat(users.findById(target.getId()).orElseThrow().getRoles())
                .containsExactlyInAnyOrder(UserRole.USER, UserRole.MODERATOR);
        assertThat(request("GET", "/admin/staff/history?userId=" + target.getId(), other, null).body())
                .contains("ONBOARDING", "OFFBOARDING", "OPERATIONS,SUPPORT").doesNotContain(target.getEmail());
    }

    @Test void adminStaffRevocationEndsLiveAccessAndInvalidatesProofAndRefresh() throws Exception {
        var manager = enroll();
        var token = staffSession(manager, UserRole.ACCESS_MANAGER);
        var agent = enroll();
        var support = staffSession(agent, UserRole.SUPPORT);
        var id = agent.user().getId();
        var pair = sessions.create(id, null, AuthSessionService.LoginMethod.TOTP);
        assertThat(request("GET", "/admin/permissions", support, null).body()).contains("admin.console.access", "admin.tickets.queue", "admin.tickets.reply");
        for (String endpoint : List.of("users", "accounts", "staff", "staff/history", "billing/invoices", "cards"))
            assertThat(request("GET", "/admin/" + endpoint, support, null).statusCode()).as(endpoint).isEqualTo(403);

        var stream = HttpClient.newHttpClient().send(HttpRequest.newBuilder(
                URI.create("http://localhost:" + port + "/api/admin/access-events"))
                .header("Cookie", support).timeout(java.time.Duration.ofSeconds(10)).build(),
                HttpResponse.BodyHandlers.ofLines());
        assertThat(stream.statusCode()).isEqualTo(200);
        try (var lines = stream.body()) {
            var url = "/admin/staff/" + id + "/roles";
            var body = json.writeValueAsString(Map.of("revision", 0, "roles", List.of(), "reason", "OFFBOARDING"));
            var proof = actionProof("PUT", url, token, manager, body);
            assertThat(request("PUT", url, token, body.replace("OFFBOARDING", "ONBOARDING"), proof).statusCode()).isEqualTo(400);
            assertThat(request("PUT", url, token, body, proof).statusCode()).isEqualTo(200);
            assertThat(request("PUT", url, token, body, proof).statusCode()).isEqualTo(400);
            assertThat(CompletableFuture.supplyAsync(() -> lines.filter(line -> line.startsWith("event:")).findFirst())
                    .get(5, TimeUnit.SECONDS)).contains("event:revoked");
        }
        assertThat(request("GET", "/admin/permissions", support, null).statusCode()).isEqualTo(401);
        assertThat(request("POST", "/auth/refresh", "refresh_token=" + pair.getRefreshToken(), null).statusCode()).isEqualTo(401);
        assertThat(users.findById(id).orElseThrow().getRoles()).containsExactly(UserRole.USER);
    }

    @Test void adminStaffCannotChangeOwnAccessOrBypassThroughCustomerActions() throws Exception {
        var manager = enroll();
        var token = staffSession(manager, UserRole.ACCESS_MANAGER);
        var id = manager.user().getId();
        var url = "/admin/staff/" + id + "/roles";
        var body = json.writeValueAsString(Map.of("revision", 0, "roles", List.of("ADMIN"), "reason", "ONBOARDING"));
        assertThat(request("PUT", url, token, body, actionProof("PUT", url, token, manager, body)).statusCode()).isEqualTo(403);
        var admin = actionAdmin(enroll());
        assertThat(request("PUT", url, admin, body).statusCode()).isEqualTo(403);
        assertThat(request("PATCH", "/users/" + id + "/edit", admin, "{\"firstName\":\"Changed\"}").statusCode()).isEqualTo(403);
        assertThatThrownBy(() -> deleteUser.execute(id)).isInstanceOf(org.springframework.security.access.AccessDeniedException.class);
        assertThat(request("GET", "/admin/staff", token, null).statusCode()).isEqualTo(200);
        assertThat(users.findById(id).orElseThrow().getRoles()).containsExactly(UserRole.ACCESS_MANAGER);
        assertThat(jdbc.queryForObject("select count(*) from admin_staff_changes where target_id = ?", Long.class, id)).isZero();
    }

    @Test void adminStaffManagersCannotConcurrentlyRemoveEachOther() throws Exception {
        var a = enroll();
        var b = enroll();
        var first = staffSession(a, UserRole.ACCESS_MANAGER);
        var second = staffSession(b, UserRole.ACCESS_MANAGER);
        var removeA = "/admin/staff/" + a.user().getId() + "/roles";
        var removeB = "/admin/staff/" + b.user().getId() + "/roles";
        var body = json.writeValueAsString(Map.of("revision", 0, "roles", List.of(), "reason", "OFFBOARDING"));
        var proofA = actionProof("PUT", removeB, first, a, body);
        var proofB = actionProof("PUT", removeA, second, b, body);
        var start = new CyclicBarrier(2);
        var pool = Executors.newFixedThreadPool(2);
        try {
            var one = pool.submit(() -> {
                start.await();
                return request("PUT", removeB, first, body, proofA).statusCode();
            });
            var two = pool.submit(() -> {
                start.await();
                return request("PUT", removeA, second, body, proofB).statusCode();
            });
            var statuses = List.of(one.get(15, TimeUnit.SECONDS), two.get(15, TimeUnit.SECONDS));
            assertThat(statuses).containsOnlyOnce(200).allMatch(status -> Set.of(200, 400, 401, 403).contains(status));
            assertThat(users.findAllById(List.of(a.user().getId(), b.user().getId())))
                    .filteredOn(user -> user.getRoles().contains(UserRole.ACCESS_MANAGER)).hasSize(1);
        } finally {
            pool.shutdownNow();
        }
    }

    @Test void adminStaffManagerMustKeepAuthenticatorAndStaleWritesFail() throws Exception {
        var manager = enroll();
        var token = staffSession(manager, UserRole.ACCESS_MANAGER);
        assertThat(mfa(token, "/me/2fa/disable", Map.of("password", PASSWORD, "code", otp(manager.secret(), 1)))
                .statusCode()).isEqualTo(403);
        assertThat(factors.existsById(manager.user().getId())).isTrue();
        var agent = enroll();
        var support = staffSession(agent, UserRole.SUPPORT);
        var url = "/admin/staff/" + agent.user().getId() + "/roles";
        var body = json.writeValueAsString(Map.of("revision", 9, "roles", List.of(), "reason", "OFFBOARDING"));
        assertThat(request("PUT", url, token, body, actionProof("PUT", url, token, manager, body)).statusCode()).isEqualTo(409);
        assertThat(request("GET", "/admin/permissions", support, null).statusCode()).isEqualTo(200);
    }

    @Test void adminSuspensionRequiresBoundProofAndReactivationPreservesActivation() throws Exception {
        var e = enroll();
        var admin = actionAdmin(e);
        var target = user();
        target.setPassword(Argon2PasswordEncoder.defaultsForSpringSecurity_v5_8().encode(PASSWORD));
        users.saveAndFlush(target);
        var pair = sessions.create(target.getId());
        var path = "/admin/users/" + target.getId();
        var suspend = path + "/suspend";
        var login = json.writeValueAsString(Map.of("email", target.getEmail(), "password", PASSWORD));
        assertThat(request("POST", suspend, admin, "{}").statusCode()).isEqualTo(400);
        var proof = actionProof(suspend, admin, e);
        assertThat(request("POST", path + "/revoke-sessions", admin, REASON, proof).statusCode()).isEqualTo(400);
        assertThat(request("POST", suspend, admin, REASON.replace("SECURITY_INCIDENT", "RISK_REVIEW"), proof)
                .statusCode()).isEqualTo(400);
        assertThat(stored(pair).getRevokedAt()).isNull();
        assertThat(request("POST", suspend, admin, REASON, proof).statusCode()).isEqualTo(200);
        assertThat(request("POST", suspend, admin, REASON, proof).statusCode()).isEqualTo(400);
        assertThat(request("GET", path, admin, null).body()).contains("\"suspended\":true");
        assertThat(request("GET", "/auth/me", cookie(pair), null).statusCode()).isEqualTo(401);
        assertThat(request("POST", "/auth/refresh", "refresh_token=" + pair.getRefreshToken(), null)
                .statusCode()).isEqualTo(401);
        assertThat(request("POST", "/auth/login", null, login).statusCode()).isEqualTo(400);
        assertThatThrownBy(() -> sessions.create(target.getId())).isInstanceOf(InvalidRtException.class);
        var history = request("GET", "/admin/actions/" + target.getId(), admin, null);
        assertThat(history.body()).contains("admin.users.suspend", "SUCCESS", "SECURITY_INCIDENT",
                e.user().getId().toString()).doesNotContain("CHALLENGED", PASSWORD, target.getEmail());
        var second = enroll();
        var reviewer = actionAdmin(second);
        var restore = path + "/reactivate";
        assertThat(request("POST", restore, reviewer, REASON, actionProof(restore, reviewer, second))
                .statusCode()).isEqualTo(200);
        assertThat(users.findById(target.getId()).orElseThrow().getIsActivated()).isFalse();
        assertThat(request("GET", "/auth/me", cookie(pair), null).statusCode()).isEqualTo(401);
        assertThat(request("POST", "/auth/login", null, login).statusCode()).isEqualTo(200);
    }

    @Test void adminRevocationEndsAllDevicesAndRequiresCurrentPermission() throws Exception {
        var target = user();
        var first = sessions.create(target.getId());
        var second = sessions.create(target.getId());
        var e = enroll();
        var admin = actionAdmin(e);
        String path = "/admin/users/" + target.getId() + "/revoke-sessions";
        var proof = actionProof(path, admin, e);
        e.user().setRoles(List.of(UserRole.USER));
        users.saveAndFlush(e.user());
        assertThat(request("POST", path, admin, REASON, proof).statusCode()).isEqualTo(403);
        assertThat(stored(first).getRevokedAt()).isNull();
        var other = enroll();
        var reviewer = actionAdmin(other);
        assertThat(request("POST", path, reviewer, REASON, actionProof(path, reviewer, other))
                .statusCode()).isEqualTo(200);
        assertThat(stored(first).getRevokedAt()).isNotNull();
        assertThat(stored(second).getRevokedAt()).isNotNull();
        assertThat(sessions.create(target.getId())).isNotNull();
    }

    @org.springframework.test.context.bean.override.mockito.MockitoBean(answers = org.mockito.Answers.RETURNS_DEEP_STUBS)
    com.stripe.StripeClient stripe;

    @Test void emergencyFreezeChecksCompanyAndRecordsUncertainAndConfirmedResults(
            @Autowired WalletRepository wallets, @Autowired CardHolderRepository holders,
            @Autowired CardRepository cards) throws Exception {
        var owner = user();
        var company = accounts.save(new Account(owner.getEmail(), "acct_" + UUID.randomUUID(), owner));
        var wallet = wallets.save(new Wallet("Travel", "fa_freeze", company));
        var holder = holders.save(new CardHolder("ich_freeze", company, owner, "Test", "Private street",
                "City", "State", "US", "12345", CardHolderStatus.active));
        var card = cards.save(new Card("ic_freeze", holder, wallet, owner, "4242", CardStatus.active,
                "visa", "virtual", "usd", 2030L));
        String path = "/admin/accounts/" + company.getId() + "/cards/" + card.getId() + "/freeze";
        String wrong = path.replace(company.getId().toString(), UUID.randomUUID().toString());
        var first = enroll();
        var admin = actionAdmin(first);
        assertThat(request("POST", wrong, admin, REASON, actionProof(wrong, admin, first))
                .statusCode()).isEqualTo(403);
        var stripeCards = stripe.v1().issuing().cards();
        org.mockito.Mockito.verifyNoInteractions(stripeCards);

        var frozen = new com.stripe.model.issuing.Card();
        frozen.setId("ic_freeze");
        frozen.setStatus("inactive");
        org.mockito.Mockito.when(stripeCards.update(eq("ic_freeze"), any(CardUpdateParams.class), any(RequestOptions.class)))
                .thenThrow(new com.stripe.exception.ApiConnectionException("Timed out"))
                .thenReturn(frozen);
        var second = enroll();
        var next = actionAdmin(second);
        var timeout = request("POST", path, next, REASON, actionProof(path, next, second));
        assertThat(timeout.statusCode()).as(timeout.body()).isEqualTo(502);
        assertThat(cards.findById(card.getId()).orElseThrow().getStatus()).isEqualTo(CardStatus.active);
        var third = enroll();
        var reviewer = actionAdmin(third);
        var result = request("POST", path, reviewer, REASON, actionProof(path, reviewer, third));
        assertThat(result.statusCode()).as(result.body()).isEqualTo(200);
        assertThat(cards.findById(card.getId()).orElseThrow().getStatus()).isEqualTo(CardStatus.inactive);
        var stale = enroll();
        var last = actionAdmin(stale);
        assertThat(request("POST", path, last, REASON, actionProof(path, last, stale)).statusCode()).isEqualTo(409);
        verify(stripeCards, org.mockito.Mockito.times(2)).update(eq("ic_freeze"),
                argThat((CardUpdateParams params) -> params.getStatus() == CardUpdateParams.Status.INACTIVE
                        && params.getSpendingControls() == null),
                argThat((RequestOptions options) -> company.getConnectAccountId().equals(options.getStripeAccount())));
        assertThat(request("GET", "/admin/actions/" + card.getId(), reviewer, null).body())
                .contains("UNCERTAIN", "SUCCESS", "DENIED", "FAILED", "admin.cards.freeze")
                .doesNotContain("Private street", "ic_freeze");
    }

    private String verifiedAdmin() throws Exception {
        var e = enroll();
        var actor = e.user();
        actor.setIsActivated(true);
        actor.setRoles(List.of(UserRole.ADMIN));
        users.saveAndFlush(actor);
        return accessCookie(mfa(beginLogin(actor), "/auth/2fa/verify",
                Map.of("method", "TOTP", "code", otp(e.secret(), 1))));
    }

    @Test void adminFinancialReadsScopeDeclinesMaskDetailsAndAuditTargets(
            @Autowired WalletRepository wallets, @Autowired CardHolderRepository holders,
            @Autowired CardRepository cards, @Autowired AuthorizationRepository authorizations) throws Exception {
        var verified = verifiedAdmin();
        var owner = user();
        var company = accounts.save(new Account(owner.getEmail(), "acct_" + UUID.randomUUID(), owner));
        var wallet = wallets.save(new Wallet("Travel", "fa_test", company));
        var holder = holders.save(new CardHolder("ich_test", company, owner, "Test", "Private street",
                "City", "State", "US", "12345", CardHolderStatus.active));
        var card = cards.save(new Card("ic_test", holder, wallet, owner, "4242", CardStatus.active,
                "visa", "virtual", "usd", 2030L));
        var declined = new Authorization("ia_test", wallet, card, false, 250L, "usd", AuthorizationStatus.CLOSED);
        declined.setDeclineReason("insufficient_funds");
        var auth = authorizations.save(declined);
        var path = "/admin/authorizations?recordId=" + auth.getId() + "&accountId=";
        var response = request("GET", path + company.getId(), verified, null,
                Map.of("X-Jexis-Search", "IA_TEST"));
        assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
        assertThat(response.body()).contains("\"page\":1", "insufficient_funds", "4242", wallet.getId().toString())
                .doesNotContain("Private street", owner.getEmail(), owner.getPhoneNumber());
        var event = jdbc.queryForMap("SELECT * FROM admin_audit_events WHERE request_id = ?",
                UUID.fromString(response.headers().firstValue("X-Request-Id").orElseThrow()));
        assertThat(event.get("target_id")).isEqualTo(auth.getId());
        assertThat(event.get("account_id")).isEqualTo(company.getId());
        assertThat(request("GET", path + UUID.randomUUID(), verified, null).body()).contains("\"total\":0");
        var risk = staffSession(enroll(), UserRole.RISK);
        var scoped = request("GET", path + company.getId(), risk, null);
        assertThat(scoped.statusCode()).isEqualTo(200);
        assertThat(scoped.body()).contains("insufficient_funds", "4242")
                .doesNotContain("Private street", company.getConnectAccountId(), owner.getEmail(), "\"City\"");
        var nestedWallet = json.readTree(scoped.body()).at("/items/0/wallet");
        assertThat(nestedWallet.get("availableBalance").isNull()).isTrue();
        assertThat(nestedWallet.at("/account/owner").isNull()).isTrue();
        assertThat(request("GET", "/authorizations/" + auth.getId(), risk, null).statusCode()).isEqualTo(403);
        assertThat(request("GET", "/admin/wallets", risk, null).statusCode()).isEqualTo(403);
        for (String directory : List.of("authorizations","transactions","wallets","cards","card-holders",
                "external-accounts","disputes","subscriptions","transfers","reconciliation","action-required","financial-activity")) {
            var invalid = request("GET", "/admin/" + directory + "?page=0", verified, null);
            assertThat(invalid.statusCode()).as(directory + " " + invalid.body()).isEqualTo(400);
        }
    }

    @Test void adminCompanyAndMemberReadsAreScopedAndMasked() throws Exception {
        var verified = verifiedAdmin();
        var owner = user();
        var shared = user();
        var company = accounts.save(new Account(owner.getEmail(), "acct_" + UUID.randomUUID(), owner));
        var other = accounts.save(new Account(shared.getEmail(), "acct_" + UUID.randomUUID(), shared));
        var sender = members.save(new Member(company, owner, Role.OWNER));
        var employee = members.save(new Member(company, shared, Role.MEMBER));
        var second = members.save(new Member(other, shared, Role.OWNER));
        var invitation = new MemberInvitation(company, sender, "pending@example.com", Role.ADMIN, Instant.now());
        invitation.notifyCapacity(Instant.now());
        invitations.save(invitation);
        var unrelated = invitations.save(new MemberInvitation(other, second, "outside@example.com", Role.ADMIN, Instant.now()));
        String path = "/admin/accounts/" + company.getId();
        var stripe = new com.stripe.model.Account();
        stripe.setDetailsSubmitted(false);
        org.mockito.Mockito.when(stripeAccount.execute(company.getConnectAccountId())).thenReturn(stripe);
        assertThat(request("GET", path + "/onboarding", verified, null).body())
                .contains("NOT_STARTED", "\"canOnboard\":false", "\"canDelete\":false");
        var result = request("GET", "/admin/accounts", verified, null,
                Map.of("X-Jexis-Search", company.getConnectAccountId()));
        assertThat(result.statusCode()).as(result.body()).isEqualTo(200);
        assertThat(result.body()).contains(company.getId().toString()).doesNotContain(other.getId().toString(), owner.getEmail());
        assertThat(request("GET", path, verified, null).body()).contains(owner.getPublicId()).doesNotContain(owner.getEmail());
        assertThat(request("GET", path, cookie(sessions.create(owner.getId())), null).statusCode()).isEqualTo(403);
        assertThat(request("GET", "/admin/accounts/" + UUID.randomUUID(), verified, null).statusCode()).isEqualTo(404);
        assertThat(request("GET", "/admin/accounts?pageSize=101", verified, null).statusCode()).isEqualTo(400);
        String byUser = "/admin/members?userId=" + shared.getId();
        assertThat(request("GET", byUser, verified, null).body()).contains(employee.getId().toString(), second.getId().toString());
        assertThat(request("GET", byUser + "&accountId=" + company.getId(), verified, null).body())
                .contains(employee.getId().toString()).doesNotContain(second.getId().toString(), sender.getId().toString());
        assertThat(request("GET", path + "/invitations", verified, null).body())
                .contains("p***@example.com", invitation.getCapacityNotifiedAt().toString().substring(0, 10), "PENDING")
                .doesNotContain(invitation.getEmail(), unrelated.getId().toString());
        assertThat(request("GET", path + "/invitations?recordId=" + unrelated.getId(), verified, null).body())
                .contains("\"total\":0");
        assertThat(request("GET", byUser + "&accountId=" + company.getId() + "&recordId=" + second.getId(),
                verified, null).body()).contains("\"total\":0");
        for (String term : List.of(invitation.getEmail(), invitation.getId().toString(), employee.getId().toString())) {
            var hit = request("GET", "/admin/search", verified, null, Map.of("X-Jexis-Search", term));
            assertThat(hit.body()).contains(company.getId().toString())
                    .doesNotContain(invitation.getEmail(), shared.getEmail(), other.getId().toString());
        }
    }

    @Autowired AuditLogRepository activity;
    @Autowired PlanRepository plans;
    @Autowired PriceRepository prices;
    @Autowired SubscriptionRepository subscriptions;
    @Autowired InvoiceRepository invoices;

    @Test void verifiedOverrideIsScopedToOneSubscriptionAndCannotOverwriteNewerValues(
            @Autowired EntitlementRepository definitions, @Autowired PlanEntitlementRepository assignments) throws Exception {
        var enrollment = enroll();
        var admin = actionAdmin(enrollment);
        var owner = user();
        var company = accounts.save(new Account(owner.getEmail(), "acct_" + UUID.randomUUID(), owner));
        var unrelated = accounts.save(new Account(owner.getEmail(), "acct_" + UUID.randomUUID(), owner));
        var plan = plans.save(new Plan(null, "Test product", UUID.randomUUID().toString(), null, true, PlanStatus.PUBLISHED));
        var price = prices.save(new Price(plan, null, "usd", 200L, "month", 1, true));
        plan.setDefaultPrice(price);
        plans.save(plan);
        var cards = definitions.save(new Entitlement("max_cards", "limit", null));
        assignments.save(new PlanEntitlement(plan, cards, "10"));
        var sub = subscriptions.save(new Subscription(owner, company, plan, price, "sub_" + company.getId(),
                SubscriptionStatus.ACTIVE, LocalDateTime.now().minusDays(1), null, false));
        subscriptions.save(new Subscription(owner, unrelated, plan, price, "sub_" + unrelated.getId(),
                SubscriptionStatus.ACTIVE, LocalDateTime.now().minusDays(1), null, false));

        String path = "/admin/accounts/" + company.getId() + "/subscriptions/" + sub.getId()
                + "/entitlements?reason=CUSTOMER_REQUEST";
        String body = json.writeValueAsString(Map.of("planId", plan.getId(), "expected", Map.of(),
                "inherited", Map.of(cards.getId(), "10"), "changes", Map.of(cards.getId(), "3")));
        var customer = cookie(sessions.create(owner.getId()));
        assertThat(request("PATCH", path, customer, body).statusCode()).isEqualTo(403);
        assertThat(request("GET", "/admin/billing/subscriptions", customer, null).statusCode()).isEqualTo(403);
        assertThat(request("GET", "/admin/plans", admin, null).body()).contains("defaultPrice", price.getId().toString());
        assertThat(request("GET", "/admin/plans/" + plan.getId() + "/entitlements", admin, null).body())
                .contains("max_cards", cards.getId().toString());
        var proof = actionProof("PATCH", path, admin, enrollment, body);
        var saved = request("PATCH", path, admin, body, proof);
        assertThat(saved.statusCode()).as(saved.body()).isEqualTo(200);
        for (String endpoint : List.of("/plans", "/plans/" + plan.getId())) {
            var catalog = request("GET", endpoint, customer, null);
            assertThat(catalog.statusCode()).as(catalog.body()).isEqualTo(200);
            assertThat(catalog.body()).contains("\"resource\":\"CARDS\"", "\"limit\":\"10\"")
                    .doesNotContain("max_cards", cards.getId().toString(), "\"limit\":\"3\"");
        }
        members.save(new Member(company, owner, Role.OWNER));
        var active = request("GET", "/accounts/" + company.getId() + "/active-subscription", customer, null);
        assertThat(active.statusCode()).as(active.body()).isEqualTo(200);
        assertThat(json.readTree(active.body()).at("/limits/0/limit").asString()).isEqualTo("3");
        assertThat(request("GET", "/admin/accounts/" + company.getId() + "/limits", admin, null).body())
                .contains("\"limit\":3", "SUBSCRIPTION");
        assertThat(request("GET", "/admin/accounts/" + unrelated.getId() + "/limits", admin, null).body())
                .contains("\"limit\":10").doesNotContain("SUBSCRIPTION");
        assertThat(request("GET", "/admin/actions/" + sub.getId(), admin, null).body())
                .contains("admin.entitlements.write", "CUSTOMER_REQUEST", "SUCCESS");
        var second = enroll();
        var reviewer = actionAdmin(second);
        var stale = request("PATCH", path, reviewer, body, actionProof("PATCH", path, reviewer, second, body));
        assertThat(stale.statusCode()).as(stale.body()).isEqualTo(409);
    }

    @Test void companyBillingActivityLimitsAndSearchUseOnlyPermittedSummaries() throws Exception {
        var verified = verifiedAdmin();
        var owner = user();
        var company = accounts.save(new Account(owner.getEmail(), "acct_" + UUID.randomUUID(), owner));
        var unrelated = accounts.save(new Account(owner.getEmail(), "acct_" + UUID.randomUUID(), owner));
        String path = "/admin/accounts/" + company.getId();
        var limits = request("GET", path + "/limits", verified, null);
        assertThat(limits.body()).contains("NO_ELIGIBLE_SUBSCRIPTION", "CARDS", "MEMBERS", "CARDHOLDERS", "WALLETS");
        var plan = plans.save(new Plan(null, "New plan", UUID.randomUUID().toString(), null, true, null));
        var price = prices.save(new Price(plan, null, "usd", 200L, "month", 1, true));
        for (Account account : List.of(company, unrelated)) {
            var subscription = new Subscription(owner, account, plan, price, "sub_" + account.getId(),
                    SubscriptionStatus.ACTIVE, LocalDateTime.now().minusDays(1), null, false);
            subscription.setStripePaymentMethodId("pm_private");
            subscriptions.save(subscription);
            var invoice = new Invoice(subscription, "in_" + account.getId(), 200L, "usd", InvoiceStatus.PAID,
                    "private_pdf", "private_url");
            invoice.setInvoiceNumber("no_" + account.getId());
            invoices.save(invoice);
            if (account == unrelated) {
                assertThat(request("GET", path + "/invoices?recordId=" + invoice.getId(), verified, null).body())
                        .contains("\"total\":0");
                assertThat(request("GET", path + "/subscriptions?recordId=" + subscription.getId(), verified, null).body())
                        .contains("\"total\":0");
            }
            activity.save(new AuditLog(account.getId(), owner.getId(), owner.getEmail(), AuditLog.ActorType.USER,
                    AuditAction.ACCOUNT_CREATED, AuditLog.ResourceType.ACCOUNT, account.getId(),
                    "private_label", Map.of(), Map.of("name", "private_value")));
        }
        assertThat(request("GET", path + "/limits", verified, null).body()).contains("LIMIT_NOT_CONFIGURED");
        for (var section : List.of("subscriptions", "invoices")) {
            var directory = request("GET", "/admin/billing/" + section + "?accountId=" + company.getId(), verified, null);
            assertThat(directory.statusCode()).as(directory.body()).isEqualTo(200);
            assertThat(directory.body()).contains(company.getId().toString(), "\"total\":1")
                    .doesNotContain(unrelated.getId().toString(), "private_url", "private_pdf", "pm_private");
        }
        for (var section : List.of("activity", "subscriptions", "invoices")) {
            var result = request("GET", path + "/" + section, verified, null);
            assertThat(result.statusCode()).as(result.body()).isEqualTo(200);
            if (section.equals("subscriptions")) assertThat(result.body()).contains("\"eligible\":true");
            assertThat(result.body()).contains(company.getId().toString(), "\"total\":1")
                    .doesNotContain(unrelated.getId().toString(), owner.getEmail(), "private");
        }
        for (String term : List.of(company.getConnectAccountId(), "sub_" + company.getId(),
                "in_" + company.getId(), company.getId().toString())) {
            var result = request("GET", "/admin/search", verified, null, Map.of("X-Jexis-Search", term));
            assertThat(result.body()).contains(company.getId().toString())
                    .doesNotContain(unrelated.getId().toString(), owner.getEmail(), "private");
        }
        var result = request("GET", "/admin/search", verified, null, Map.of("X-Jexis-Search", owner.getEmail()));
        assertThat(result.body()).contains(owner.getPublicId()).doesNotContain(owner.getEmail());
    }

    @Test void adminDirectoryFiltersSortsAndMasksContacts() throws Exception {
        String verified = verifiedAdmin();
        var first = user();
        var second = user();
        var term = UUID.randomUUID().toString();
        first.setFirstName(term);
        second.setFirstName(term);
        first.setLastName("Alpha");
        second.setLastName("Beta");
        users.saveAllAndFlush(List.of(first, second));
        String url = "/admin/users?pageSize=1&sortBy=lastName&sortDirection=asc&role=USER&isActivated=false";
        var page = request("GET", url + "&page=2", verified, null, Map.of("X-Jexis-Search", term));
        assertThat(page.statusCode()).as(page.body()).isEqualTo(200);
        assertThat(page.body()).contains(second.getId().toString(), second.getPublicId(), "\"pages\":2")
                .doesNotContain(first.getId().toString(), second.getEmail(), second.getPhoneNumber(), "password");
        var byEmail = request("GET", "/admin/users?search=" + first.getEmail(), verified, null);
        assertThat(byEmail.body()).contains(first.getId().toString()).doesNotContain(first.getEmail());
        var detail = request("GET", "/admin/users/" + second.getId(), verified, null);
        assertThat(detail.body()).contains(second.getPublicId()).doesNotContain(second.getEmail(), second.getPhoneNumber(),
                "password", "activationToken", "stripeCustomerId");
        for (String invalid : List.of("page=0", "pageSize=101", "sortBy=password", "sortDirection=bad")) {
            assertThat(request("GET", "/admin/users?" + invalid, verified, null).statusCode()).isEqualTo(400);
        }
    }

    @Test void deletionRevokesEveryDeviceAndBlocksNewSessions() throws Exception {
        User user = user();
        TokenPair first = sessions.create(user.getId());
        TokenPair second = sessions.create(user.getId());
        deleteUser.execute(user.getId());
        assertThat(users.findByIdAndIsDeletedFalse(user.getId())).isEmpty();
        for (TokenPair pair : List.of(first, second)) {
            assertThat(stored(pair).getRevokedAt()).isNotNull();
            assertThatThrownBy(() -> refresh.execute(pair.getRefreshToken())).isInstanceOf(InvalidRtException.class);
            assertThat(request("GET", "/accounts/me", cookie(pair), null).statusCode()).isEqualTo(401);
        }
        assertThatThrownBy(() -> sessions.create(user.getId())).isInstanceOf(InvalidRtException.class);
    }

    @Test void deletionRemovesMembershipsByUserIdWithoutDeletingOtherMembers() throws Exception {
        User target = user();
        User other = user();
        var account = accounts.saveAndFlush(new com.jexis.jexis_backend.account.domain.entities.Account(
                other.getEmail(), "acct_" + UUID.randomUUID(), other));
        var targetMember = members.saveAndFlush(new com.jexis.jexis_backend.member.domain.entities.Member(
                account, target, com.jexis.jexis_backend.member.domain.enums.Role.MEMBER));
        var otherMember = members.saveAndFlush(new com.jexis.jexis_backend.member.domain.entities.Member(
                account, other, com.jexis.jexis_backend.member.domain.enums.Role.OWNER));
        var pair = sessions.create(target.getId());
        assertThat(request("POST", "/users/" + target.getId() + "/delete", cookie(pair), null).statusCode()).isEqualTo(200);
        assertThat(members.findById(targetMember.getId())).isEmpty();
        assertThat(members.findById(otherMember.getId())).isPresent();
        var history = request("GET", "/accounts/" + account.getId() + "/audit-logs",
                cookie(sessions.create(other.getId())), null);
        assertThat(history.statusCode()).isEqualTo(200);
        assertThat(history.body()).contains("MEMBER_REMOVED", target.getId().toString(), targetMember.getId().toString())
                .doesNotContain(otherMember.getId().toString(), target.getEmail());
    }

    @Test void deletedFlagAloneBlocksAccessAndRefresh() throws Exception {
        User user = user();
        TokenPair pair = sessions.create(user.getId());
        user.setIsDeleted(true);
        users.saveAndFlush(user);
        assertThatThrownBy(() -> refresh.execute(pair.getRefreshToken())).isInstanceOf(InvalidRtException.class);
        assertThat(request("GET", "/accounts/me", cookie(pair), null).statusCode()).isEqualTo(401);
    }

    @Test void missingMalformedAndUnregisteredRefreshTokensAreUnauthorized() throws Exception {
        assertThat(request("POST", "/auth/refresh", null, null).statusCode()).isEqualTo(401);
        assertThat(request("POST", "/auth/refresh", "refresh_token=broken", null).statusCode()).isEqualTo(401);
        User user = user();
        TokenPair unregistered = jwt.generateTokens(user.getId(), user.getFirstName(), user.getEmail(),
                user.getIsActivated(), user.getRoles(), UUID.randomUUID());
        assertThatThrownBy(() -> refresh.execute(unregistered.getRefreshToken())).isInstanceOf(InvalidRtException.class);
        assertThat(request("GET", "/accounts/me", cookie(unregistered), null).statusCode()).isEqualTo(401);
    }

    @Test void legacySignedTokensAreRejected() throws Exception {
        User user = user();
        String legacy = io.jsonwebtoken.Jwts.builder().claim("id", user.getId().toString())
                .setExpiration(Date.from(Instant.now().plusSeconds(600)))
                .signWith(io.jsonwebtoken.security.Keys.hmacShaKeyFor(
                        "test-refresh-secret-at-least-32-characters-long".getBytes(java.nio.charset.StandardCharsets.UTF_8)))
                .compact();
        assertThat(request("POST", "/auth/refresh", "refresh_token=" + legacy, null).statusCode()).isEqualTo(401);
    }

    @Test void accessAndRefreshTokensCannotBeInterchangedEvenWithIdenticalSigningKeys() {
        JwtUtil sameKeys = new JwtUtil("a-long-test-secret-of-at-least-32-bytes", "a-long-test-secret-of-at-least-32-bytes");
        TokenPair tokens = sameKeys.generateTokens(UUID.randomUUID(), "Test", "test@example.com", true,
                List.of(UserRole.USER), UUID.randomUUID());
        assertThat(sameKeys.validateAccessToken(tokens.getRefreshToken())).isFalse();
        assertThat(sameKeys.validateRefreshToken(tokens.getAccessToken())).isFalse();
    }

    @Test void expiredStoredSessionCannotRefreshOrAuthenticate() throws Exception {
        TokenPair pair = sessions.create(user().getId());
        AuthSession session = stored(pair);
        session.setExpiresAt(Instant.now().minusSeconds(1));
        repository.saveAndFlush(session);
        assertThatThrownBy(() -> refresh.execute(pair.getRefreshToken())).isInstanceOf(InvalidRtException.class);
        assertThat(request("GET", "/accounts/me", cookie(pair), null).statusCode()).isEqualTo(401);
    }

    @Test void expiredAccessCookieDoesNotPreventValidRefresh() throws Exception {
        User user = user();
        TokenPair pair = sessions.create(user.getId());
        String expiredAccess = io.jsonwebtoken.Jwts.builder().claim("id", user.getId().toString())
                .claim("sid", stored(pair).getId().toString()).claim("token_use", "access")
                .setExpiration(Date.from(Instant.now().minusSeconds(60)))
                .signWith(io.jsonwebtoken.security.Keys.hmacShaKeyFor(
                        "test-access-secret-at-least-32-characters-long".getBytes(java.nio.charset.StandardCharsets.UTF_8)))
                .compact();
        assertThat(request("POST", "/auth/refresh", "access_token=" + expiredAccess
                + "; refresh_token=" + pair.getRefreshToken(), null).statusCode()).isEqualTo(200);
    }

    @Test void signupIssuesARegisteredSession() throws Exception {
        String unique = Long.toString(System.nanoTime());
        String body = "{\"firstName\":\"New\",\"lastName\":\"User\",\"email\":\"" + unique
                + "@example.com\",\"phoneNumber\":null,\"password\":\"password-123\"}";
        var response = request("POST", "/auth/signup", null, body, Map.of("User-Agent", MOBILE));
        assertThat(response.statusCode()).isEqualTo(200);
        String refreshCookie = response.headers().allValues("Set-Cookie").stream()
                .filter(value -> value.startsWith("refresh_token=")).findFirst().orElseThrow().split(";", 2)[0];
        UUID sessionId = UUID.fromString(jwt.extractClaimsRt(refreshCookie.substring("refresh_token=".length()))
                .get("sid", String.class));
        assertThat(repository.findById(sessionId).orElseThrow().getBrowser()).isEqualTo("Safari");
        assertThat(request("POST", "/auth/refresh", refreshCookie, null).statusCode()).isEqualTo(200);
    }

    @Test void loginIssuesRegisteredSessionAndRejectsDeletedUsers() throws Exception {
        User user = user();
        user.setPassword(new Argon2PasswordEncoder(16, 32, 1, 60000, 10).encode("password-123"));
        users.saveAndFlush(user);
        String body = "{\"email\":\"" + user.getEmail() + "\",\"password\":\"password-123\"}";
        var response = request("POST", "/auth/login", null, body, Map.of("User-Agent", DESKTOP));
        assertThat(response.statusCode()).isEqualTo(200);
        String refreshCookie = response.headers().allValues("Set-Cookie").stream()
                .filter(value -> value.startsWith("refresh_token=")).findFirst().orElseThrow().split(";", 2)[0];
        UUID sessionId = UUID.fromString(jwt.extractClaimsRt(refreshCookie.substring("refresh_token=".length()))
                .get("sid", String.class));
        assertThat(repository.findById(sessionId).orElseThrow().getBrowser()).isEqualTo("Chrome");
        assertThat(request("POST", "/auth/refresh", refreshCookie, null).statusCode()).isEqualTo(200);
        deleteUser.execute(user.getId());
        assertThat(request("POST", "/auth/login", null, body).statusCode()).isEqualTo(400);
    }

    private String resetToken(User user) {
        String token = UUID.randomUUID().toString();
        resetTokens.saveAndFlush(new com.jexis.jexis_backend.passwordResetToken.domain.entities.PasswordResetToken(
                user, HashUtils.sha256(token), LocalDateTime.now().plusMinutes(30), LocalDateTime.now()));
        return token;
    }

    private HttpResponse<String> reset(String token, String passwordJson) throws Exception {
        return request("POST", "/users/reset-password/confirm", null,
                "{\"token\":\"" + token + "\",\"password\":" + passwordJson + "}");
    }

    @Test void invalidResetPasswordsLeaveCredentialsSessionsAndTokenUntouched() throws Exception {
        User user = user();
        TokenPair pair = sessions.create(user.getId());
        String token = resetToken(user);
        for (String value : List.of("null", "\"\"", "\"        \"", "\"1234567\"", "\"" + "x".repeat(129) + "\"")) {
            assertThat(reset(token, value).statusCode()).isEqualTo(400);
        }
        assertThat(users.findById(user.getId()).orElseThrow().getPassword()).isEqualTo("unused-hash");
        assertThat(stored(pair).getRevokedAt()).isNull();
        assertThat(resetTokens.findByTokenHash(HashUtils.sha256(token)).orElseThrow().getUsedAt()).isNull();
    }

    @Test void concurrentResetAllowsOnlyOnePasswordAndRejectsReplay() throws Exception {
        User user = user();
        TokenPair pair = sessions.create(user.getId());
        String token = resetToken(user);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        try {
            List<Future<Integer>> results = new ArrayList<>();
            for (String password : List.of("first-password", "second-password")) {
                results.add(executor.submit(() -> {
                    ready.countDown();
                    if (!start.await(5, TimeUnit.SECONDS)) throw new AssertionError("Reset barrier timed out");
                    return reset(token, "\"" + password + "\"").statusCode();
                }));
            }
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            start.countDown();
            int first = results.get(0).get(20, TimeUnit.SECONDS);
            int second = results.get(1).get(20, TimeUnit.SECONDS);
            assertThat(List.of(first, second)).containsExactlyInAnyOrder(200, 400);
            String hash = users.findById(user.getId()).orElseThrow().getPassword();
            assertThat(new Argon2PasswordEncoder(16, 32, 1, 60000, 10)
                    .matches(first == 200 ? "first-password" : "second-password", hash)).isTrue();
            assertThat(resetTokens.findByTokenHash(HashUtils.sha256(token)).orElseThrow().getUsedAt()).isNotNull();
            assertThat(stored(pair).getRevokedAt()).isNotNull();
            assertThat(reset(token, "\"third-password\"").statusCode()).isEqualTo(400);
            assertThat(users.findById(user.getId()).orElseThrow().getPassword()).isEqualTo(hash);
        } finally { executor.shutdownNow(); }
    }

    @Test void failedResetRollsBackPasswordConsumptionAndSessionRevocation() throws Exception {
        User user = user();
        TokenPair pair = sessions.create(user.getId());
        String token = resetToken(user);
        org.mockito.Mockito.doAnswer(invocation -> {
            invocation.callRealMethod();
            throw new IllegalStateException("simulated failure after password write");
        }).when(changePassword).execute(user.getId(), "new-password-123");
        assertThat(reset(token, "\"new-password-123\"").statusCode()).isEqualTo(500);
        assertThat(users.findById(user.getId()).orElseThrow().getPassword()).isEqualTo("unused-hash");
        assertThat(stored(pair).getRevokedAt()).isNull();
        assertThat(resetTokens.findByTokenHash(HashUtils.sha256(token)).orElseThrow().getUsedAt()).isNull();
        org.mockito.Mockito.reset(changePassword);
        assertThat(reset(token, "\"new-password-123\"").statusCode()).isEqualTo(200);
    }

    @Test void expiredUnknownAndBlankResetTokensCannotChangePassword() throws Exception {
        User user = user();
        String token = resetToken(user);
        var expired = resetTokens.findByTokenHash(HashUtils.sha256(token)).orElseThrow();
        expired.setExpiresAt(LocalDateTime.now().minusSeconds(1));
        resetTokens.saveAndFlush(expired);
        for (String invalid : List.of(token, "unknown", "", "   ")) {
            assertThat(reset(invalid, "\"new-password-123\"").statusCode()).isEqualTo(400);
        }
        assertThat(users.findById(user.getId()).orElseThrow().getPassword()).isEqualTo("unused-hash");
        assertThat(resetTokens.findById(expired.getId()).orElseThrow().getUsedAt()).isNull();
    }


    @Autowired tools.jackson.databind.ObjectMapper json;
    @Autowired com.jexis.jexis_backend.auth.infrastructure.UserTwoFactorRepository factors;

    private HttpResponse<String> mfa(String cookie, String endpoint, Map<String, String> body) throws Exception {
        return request("POST", endpoint, cookie, json.writeValueAsString(body), Map.of("X-Jexis-Action", "two-factor"));
    }

    private String otp(String secret, int offset) throws Exception {
        var key = new javax.crypto.spec.SecretKeySpec(org.bouncycastle.util.encoders.Base32.decode(secret), "HmacSHA1");
        return new com.eatthepath.otp.TimeBasedOneTimePasswordGenerator()
                .generateOneTimePasswordString(key, Instant.now().plusSeconds(offset * 30L), Locale.ROOT);
    }

    private static final String PASSWORD = "password-123";
    private record Enrollment(User user, String cookie, String secret, String backup) {}

    private Enrollment enroll() throws Exception {
        var user = user();
        user.setPassword(Argon2PasswordEncoder.defaultsForSpringSecurity_v5_8().encode(PASSWORD));
        users.saveAndFlush(user);
        String other = cookie(sessions.create(user.getId()));
        String current = cookie(sessions.create(user.getId()));
        var response = mfa(current, "/me/2fa/setup", Map.of("password", PASSWORD));
        assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
        assertThat(response.headers().firstValue("Cache-Control").orElse("")).contains("no-store");
        var setup = json.readTree(response.body());
        String secret = setup.get("secret").asString();
        String id = setup.get("challengeId").asString();
        assertThat(factors.existsById(user.getId())).isFalse();
        assertThat(mfa(other, "/me/2fa/confirm", Map.of("challengeId", id, "code", otp(secret, 0))).statusCode())
                .isEqualTo(400);
        var confirm = mfa(current, "/me/2fa/confirm", Map.of("challengeId", id, "code", otp(secret, 0)));
        assertThat(confirm.statusCode()).as(confirm.body()).isEqualTo(200);
        var codes = json.readTree(confirm.body()).get("codes");
        assertThat(codes.size()).isEqualTo(10);
        assertThat(request("GET", "/auth/me", other, null).statusCode()).isEqualTo(401);
        assertThat(request("GET", "/me/2fa", current, null).body()).contains("\"enabled\":true", "\"remaining\":10")
                .doesNotContain(secret, codes.get(0).asString());
        return new Enrollment(user, current, secret, codes.get(0).asString());
    }

    @Test void onlyAccountManagersSeeMemberTwoFactorStatus() throws Exception {
        var enrolled = enroll();
        User owner = user(), admin = user(), viewer = user();
        var account = accounts.saveAndFlush(new Account(owner.getEmail(), "acct_" + UUID.randomUUID(), owner));
        members.save(new Member(account, owner, Role.OWNER));
        members.save(new Member(account, admin, Role.ADMIN));
        var disabled = members.save(new Member(account, viewer, Role.MEMBER));
        var enabled = members.save(new Member(account, enrolled.user(), Role.MEMBER));
        String path = "/accounts/" + account.getId() + "/members";

        for (User manager : List.of(owner, admin)) {
            String cookie = cookie(sessions.create(manager.getId()));
            assertThat(request("GET", "/admin/users", cookie, null).statusCode()).isEqualTo(403);
            var directory = request("GET", path + "?role=MEMBER", cookie, null);
            assertThat(directory.statusCode()).as(directory.body()).isEqualTo(200);
            var rows = json.readTree(directory.body()).get("items");
            assertThat(rows.size()).isEqualTo(2);
            for (var row : rows) {
                boolean expected = row.get("id").asString().equals(enabled.getId().toString());
                assertThat(row.get("twoFactorEnabled").booleanValue()).isEqualTo(expected);
                assertThat(row.get("user").has("twoFactorEnabled")).isFalse();
            }
            for (var target : List.of(enabled, disabled)) {
                var detail = request("GET", path + "/" + target.getId(), cookie, null);
                assertThat(detail.statusCode()).as(detail.body()).isEqualTo(200);
                assertThat(json.readTree(detail.body()).get("twoFactorEnabled").booleanValue())
                        .isEqualTo(target == enabled);
                assertThat(detail.body()).doesNotContain(enrolled.secret(), enrolled.backup(), "encryptedSecret", "enabledAt");
            }
        }

        var other = accounts.saveAndFlush(new Account(viewer.getEmail(), "acct_" + UUID.randomUUID(), viewer));
        members.save(new Member(other, viewer, Role.OWNER));
        String viewerCookie = cookie(sessions.create(viewer.getId()));
        assertThat(request("GET", path, viewerCookie, null).statusCode()).isEqualTo(403);
        var detail = request("GET", path + "/" + enabled.getId(), viewerCookie, null);
        assertThat(detail.statusCode()).isEqualTo(200);
        assertThat(detail.body()).doesNotContain("twoFactorEnabled");
        assertThat(request("GET", "/accounts/" + other.getId() + "/members/" + enabled.getId(),
                viewerCookie, null).statusCode()).isEqualTo(404);
    }

    private String beginLogin(User user) throws Exception {
        var login = request("POST", "/auth/login", null,
                json.writeValueAsString(Map.of("email", user.getEmail(), "password", PASSWORD)));
        assertThat(login.statusCode()).isEqualTo(202);
        assertThat(login.body()).contains("MFA_REQUIRED").doesNotContain(user.getEmail());
        var cookies = login.headers().allValues("Set-Cookie");
        assertThat(cookies).hasSize(1);
        assertThat(cookies.get(0)).startsWith("mfa_challenge=").contains("HttpOnly", "Secure", "SameSite=Strict");
        return cookies.get(0).split(";")[0];
    }

    @Test void twoFactorLoginIsSingleUseAndPasswordResetInvalidatesPendingChallenges() throws Exception {
        var e = enroll();
        var pending = beginLogin(e.user());
        assertThat(request("GET", "/auth/me", pending, null).statusCode()).isEqualTo(401);
        var proof = Map.of("method", "TOTP", "code", otp(e.secret(), 1));
        var verified = mfa(pending, "/auth/2fa/verify", proof);
        assertThat(verified.statusCode()).as(verified.body()).isEqualTo(200);
        assertThat(verified.headers().allValues("Set-Cookie").toString()).contains("access_token=", "refresh_token=");
        assertThat(mfa(pending, "/auth/2fa/verify", proof).body()).contains("MFA_EXPIRED");
        pending = beginLogin(e.user());
        assertThat(mfa(pending, "/auth/2fa/verify", proof).body()).contains("MFA_REUSED");
        changePassword.execute(e.user().getId(), "new-password");
        assertThat(mfa(pending, "/auth/2fa/verify", Map.of("method", "RECOVERY_CODE", "code", e.backup())).body())
                .contains("MFA_EXPIRED");
        assertThat(factors.existsById(e.user().getId())).isTrue();
    }

    @Test void recoveryCodeHasOneWinnerAndCanReplaceLostDevice() throws Exception {
        var e = enroll();
        var first = beginLogin(e.user());
        var second = beginLogin(e.user());
        var proof = Map.of("method", "RECOVERY_CODE", "code", e.backup());
        var pool = Executors.newFixedThreadPool(2);
        try {
            var a = pool.submit(() -> mfa(first, "/auth/2fa/verify", proof));
            var b = pool.submit(() -> mfa(second, "/auth/2fa/verify", proof));
            assertThat(List.of(a.get().statusCode(), b.get().statusCode())).containsExactlyInAnyOrder(200, 400);
            var success = a.get().statusCode() == 200 ? a.get() : b.get();
            String recovered = success.headers().allValues("Set-Cookie").stream()
                    .filter(c -> c.startsWith("access_token=")).findFirst().orElseThrow().split(";")[0];
            assertThat(request("GET", "/me/2fa", recovered, null).body()).contains("\"remaining\":9", "\"recovered\":true");
            verify(emailProducer).sendEmailTask(argThat(task -> e.user().getEmail().equals(task.getTo())
                    && task.getSubject().contains("recovery code") && !task.getBody().contains(e.backup())));
            var setup = json.readTree(mfa(recovered, "/me/2fa/setup", Map.of("password", PASSWORD)).body());
            assertThat(mfa(recovered, "/me/2fa/confirm", Map.of("challengeId", setup.get("challengeId").asString(),
                    "code", otp(setup.get("secret").asString(), 0))).statusCode()).isEqualTo(200);
            assertThat(request("GET", "/auth/me", e.cookie(), null).statusCode()).isEqualTo(401);
        } finally {
            pool.shutdownNow();
        }
    }

    @Test void stepUpRequiresPasswordAndFreshOtpAndBindsProofToSessionAndAction() throws Exception {
        var e = enroll();
        var prompt = request("POST", "/users/change-password", e.cookie(), null);
        assertThat(prompt.statusCode()).as(prompt.body()).isEqualTo(403);
        assertThat(prompt.body()).contains("STEP_UP_REQUIRED", "CHANGE_PASSWORD");
        String id = json.readTree(prompt.body()).get("challengeId").asString();
        var code = otp(e.secret(), 1);
        assertThat(mfa(e.cookie(), "/me/2fa/step-up", Map.of("challengeId", id, "code", code)).body())
                .contains("MFA_PASSWORD");
        var grant = mfa(e.cookie(), "/me/2fa/step-up", Map.of("challengeId", id, "code", code, "password", PASSWORD));
        assertThat(grant.statusCode()).as(grant.body()).isEqualTo(200);
        var headers = Map.of("X-Jexis-Proof", json.readTree(grant.body()).get("proof").asString());
        String other = cookie(sessions.create(e.user().getId()));
        assertThat(request("POST", "/users/change-password", other, null, headers).statusCode()).isEqualTo(400);
        assertThat(request("POST", "/users/" + e.user().getId() + "/delete", e.cookie(), null, headers).statusCode())
                .isEqualTo(400);
        assertThat(request("POST", "/users/change-password", e.cookie(), null, headers).statusCode()).isEqualTo(200);
        assertThat(request("POST", "/users/change-password", e.cookie(), null, headers).statusCode()).isEqualTo(400);
    }

    @Test void attemptsPersistAndRegenerationInvalidatesOldCodesAndChallenges() throws Exception {
        var e = enroll();
        var challenge = beginLogin(e.user());
        for (int i = 0; i < 5; i++)
            assertThat(mfa(challenge, "/auth/2fa/verify", Map.of("method", "TOTP", "code", "bad")).statusCode())
                    .isEqualTo(400);
        var recovery = Map.of("method", "RECOVERY_CODE", "code", e.backup());
        assertThat(mfa(challenge, "/auth/2fa/verify", recovery).body()).contains("MFA_EXPIRED");
        var pending = beginLogin(e.user());
        var result = mfa(e.cookie(), "/me/2fa/recovery-codes", Map.of("password", PASSWORD, "code", otp(e.secret(), 1)));
        assertThat(result.statusCode()).isEqualTo(200);
        assertThat(mfa(pending, "/auth/2fa/verify", recovery).body()).contains("MFA_EXPIRED");
        assertThat(mfa(beginLogin(e.user()), "/auth/2fa/verify", recovery).body()).contains("MFA_INVALID");
    }


    @Autowired com.jexis.jexis_backend.auth.infrastructure.TwoFactorChallengeRepository challenges;
    @Autowired com.jexis.jexis_backend.auth.application.security.StepUpService stepUp;

    @Test void expiredChallengeAndMissingCsrfHeaderCannotChangeCredentials() throws Exception {
        var e = enroll();
        var pending = beginLogin(e.user());
        var challenge = challenges.findByTokenHashAndUserIdAndExpiresAtAfter(
                HashUtils.sha256(pending.split("=")[1]), e.user().getId(), Instant.now()).orElseThrow();
        challenge.setExpiresAt(Instant.now().minusSeconds(1));
        challenges.saveAndFlush(challenge);
        assertThat(mfa(pending, "/auth/2fa/verify", Map.of("method", "RECOVERY_CODE", "code", e.backup())).body())
                .contains("MFA_EXPIRED");
        var credentials = Map.of("password", PASSWORD, "code", otp(e.secret(), 1));
        assertThat(request("POST", "/me/2fa/disable", e.cookie(), json.writeValueAsString(credentials)).statusCode())
                .isBetween(400, 499);
        assertThat(mfa(e.cookie(), "/me/2fa/disable", Map.of("password", "incorrect", "code", credentials.get("code")))
                .body()).contains("MFA_PASSWORD");
        assertThat(factors.existsById(e.user().getId())).isTrue();
        assertThat(mfa(e.cookie(), "/me/2fa/disable", credentials).statusCode()).isEqualTo(200);
        assertThat(request("GET", "/me/2fa", e.cookie(), null).body()).contains("\"enabled\":false", "\"remaining\":0");
        var login = request("POST", "/auth/login", null,
                json.writeValueAsString(Map.of("email", e.user().getEmail(), "password", PASSWORD)));
        assertThat(login.statusCode()).isEqualTo(200);
    }

    @Test void withdrawalGrantRequiresTheSameArgumentsEvenWhenVerifiedOnTheLastAttempt() throws Exception {
        var e = enroll();
        var principal = sessions.authenticate(jwt.extractClaimsAt(e.cookie().substring("access_token=".length())),
                null, false).orElseThrow();
        var purpose = com.jexis.jexis_backend.auth.application.security.StepUpService.Purpose.WITHDRAW;
        String token = stepUp.authorize(principal, purpose, "wallet,bank,100", null).challengeId();
        for (int i = 0; i < 4; i++) {
            assertThatThrownBy(() -> stepUp.verify(principal, token, null, "wrong"))
                    .isInstanceOf(com.jexis.jexis_backend.auth.domain.exception.TwoFactorException.class);
        }
        var grant = stepUp.verify(principal, token, null, otp(e.secret(), 1));
        assertThatThrownBy(() -> stepUp.authorize(principal, purpose, "wallet,bank,200", grant.proof()))
                .isInstanceOf(com.jexis.jexis_backend.auth.domain.exception.TwoFactorException.class);
        assertThat(stepUp.authorize(principal, purpose, "wallet,bank,100", grant.proof())).isNull();
        assertThatThrownBy(() -> stepUp.authorize(principal, purpose, "wallet,bank,100", grant.proof()))
                .isInstanceOf(com.jexis.jexis_backend.auth.domain.exception.TwoFactorException.class);
    }

}
