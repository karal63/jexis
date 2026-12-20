package com.jexis.jexis_backend.auth.presentation;

import com.jexis.jexis_backend.auth.application.security.AuthSessionService;
import com.jexis.jexis_backend.common.ratelimit.RateLimitService;

import java.time.Duration;

import com.jexis.jexis_backend.auth.application.dto.*;
import com.jexis.jexis_backend.auth.application.useCases.*;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import com.jexis.jexis_backend.user.application.dto.CreateDto;
import jakarta.validation.Valid;
import jakarta.servlet.http.HttpServletRequest;

/**
 * AuthController
 * REST controller in the presentation layer responsible for exposing
 * authentication-related HTTP endpoints.
 * It handles request routing, input validation, and response mapping,
 * delegating all business logic execution to dedicated authentication use case
 * services (application layer).
 * This class does not contain domain logic; its role is limited to
 * orchestrating request/response flow between the client and the
 * application layer.
 * Author: Leo
 */
@RestController
@RequestMapping("/auth")
@RequiredArgsConstructor
public class AuthController {
    private final com.jexis.jexis_backend.user.application.useCases.GetUserUseCase getUserUseCase;
    private final com.jexis.jexis_backend.common.dtoHelpers.DtoHelper dtoHelper;
    private final AuthSessionService sessions;

    @GetMapping("/me")
    public com.jexis.jexis_backend.user.application.dto.UserResponseDto currentUser(
            @org.springframework.security.core.annotation.AuthenticationPrincipal AuthUser user) {
        return dtoHelper.toUserDto(getUserUseCase.execute(user.id()));
    }

    private final RequestPasswordResetUseCase requestPasswordResetUseCase;
    private final RateLimitService rateLimits;
    public final SignupUseCase signupUseCase;
    public final LoginUseCase loginUseCase;
    private final VerifyTwoFactorLoginUseCase verifyLogin;
    public final RefreshTokensUseCase refreshTokensUseCase;

    /**
     * Endpoint to create a new account (signup).
     * <p>
     * This endpoint accepts a JSON body with the necessary account details (e.g.,
     * email, password). It deligates the account creation logic to the
     * SignupUseCase, which handles all the necessary validations, password hashing,
     * and persistence.
     * <p>
     * Endpoint: POST /auth/signup
     *
     * @param body the request body containing the account details
     * @return the created account and tokens
     */
    @PostMapping("/signup")
    public ResponseEntity<?> signup(@Valid @RequestBody CreateDto body, HttpServletRequest request) {
        SignupResult result = signupUseCase.execute(body, request.getHeader(HttpHeaders.USER_AGENT));
        TokenPair tokens = result.tokens();

        ResponseCookie accessCookie = ResponseCookie.from("access_token", tokens.getAccessToken())
                .httpOnly(true)
                .secure(true) // set false only for local dev without HTTPS
                .path("/")
                .maxAge(Duration.ofMinutes(15))
                .sameSite("Strict") // or "Lax" / "None"
                .build();

        ResponseCookie refreshCookie = ResponseCookie.from("refresh_token", tokens.getRefreshToken())
                .httpOnly(true)
                .secure(true)
                .path("/")
                .maxAge(Duration.ofDays(30))
                .sameSite("Strict")
                .build();

        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, accessCookie.toString())
                .header(HttpHeaders.SET_COOKIE, refreshCookie.toString())
                .body(result.user());
    }

    /**
     * Endpoint to log out from existing account.
     * This endpoint revokes the current session and clears authentication cookies with empty
     * values and immediate expiration
     * Endpoint: POST /auth/logout (GET retained for existing clients)
     *
     * @return a response with cleared cookies
     */
    @RequestMapping(value = "/logout", method = {RequestMethod.POST, RequestMethod.GET})
    public ResponseEntity<?> logout(
            @CookieValue(name = "refresh_token", required = false) String refreshToken,
            @CookieValue(name = "access_token", required = false) String accessToken) {
        sessions.logout(refreshToken, accessToken);
        return clearSessionCookies(ResponseEntity.ok()).build();
    }

    /**
     * Endpoint to log in an existing account.
     * This endpoint accepts a JSON body with the login credentials (e.g., email and
     * password). It deligates the authentication logic to the LoginUseCase
     * Endpoint: POST /auth/login
     *
     * @param body the request body containing the login credentials
     * @return account and tokens
     */
    @PostMapping("/login")
    public ResponseEntity<?> login(@Valid @RequestBody LoginDto body, HttpServletRequest request) {
        rateLimits.check("login-identity", request.getRemoteAddr() + "|"
                + RateLimitService.normalizeEmail(body.email()));
        var outcome = loginUseCase.execute(body, request.getHeader(HttpHeaders.USER_AGENT));
        if (outcome.challenge() != null) {
            return ResponseEntity.accepted().cacheControl(org.springframework.http.CacheControl.noStore())
                    .header(HttpHeaders.SET_COOKIE, challengeCookie(outcome.challenge(), 300))
                    .body(java.util.Map.of("status", "MFA_REQUIRED", "expiresIn", 300,
                            "methods", java.util.List.of("TOTP", "RECOVERY_CODE")));
        }
        return signedIn(outcome.login(), false);
    }

    public record Verification(String method, String code) {}

    @PostMapping("/2fa/verify")
    public ResponseEntity<?> verify(@CookieValue(name = "mfa_challenge", required = false) String challenge,
            @RequestBody Verification body, @RequestHeader("X-Jexis-Action") String action, HttpServletRequest request) {
        if (!"two-factor".equals(action)) return ResponseEntity.status(403).build();
        var result = verifyLogin.execute(challenge, body.method(), body.code(), request.getHeader(HttpHeaders.USER_AGENT));
        return signedIn(result, true);
    }

    private String challengeCookie(String value, int seconds) {
        return ResponseCookie.from("mfa_challenge", value).httpOnly(true).secure(true).sameSite("Strict")
                .path("/api/auth/2fa/verify").maxAge(seconds).build().toString();
    }

    private ResponseEntity<?> signedIn(LoginResult result, boolean clearChallenge) {
        TokenPair tokens = result.tokens();

        ResponseCookie accessCookie = ResponseCookie.from("access_token", tokens.getAccessToken())
                .httpOnly(true)
                .secure(true)
                .path("/")
                .maxAge(Duration.ofMinutes(15))
                .sameSite("Strict")
                .build();

        ResponseCookie refreshCookie = ResponseCookie.from("refresh_token", tokens.getRefreshToken())
                .httpOnly(true)
                .secure(true)
                .path("/")
                .maxAge(Duration.ofDays(30))
                .sameSite("Strict")
                .build();

        var response = ResponseEntity.ok();
        if (clearChallenge) response.header(HttpHeaders.SET_COOKIE, challengeCookie("", 0));
        return response
                .header(HttpHeaders.SET_COOKIE, accessCookie.toString())
                .header(HttpHeaders.SET_COOKIE, refreshCookie.toString())
                .body(result.user());
    }

    /**
     * Endpoint to refresh authentication tokens.
     * This endpoint accepts a refresh token. It deligates the token refresh logic
     * to the refreshTokensUseCase, which handles all the necessary validations,
     * password
     * hashing, and persistence.
     * Endpoint: POST /auth/refresh
     *
     * @param cookie refresh_token the request body containing the account details
     * @return account and tokens
     */
    @PostMapping("/refresh")
    public ResponseEntity<?> refresh(@CookieValue(name = "refresh_token", required = false) String refreshToken) {
        LoginResult result = refreshTokensUseCase.execute(refreshToken);
        return signedIn(result, false);
    }

    static ResponseEntity.HeadersBuilder<?> clearSessionCookies(ResponseEntity.HeadersBuilder<?> response) {
        for (String name : new String[] {"access_token", "refresh_token"}) {
            ResponseCookie cookie = ResponseCookie.from(name, "").httpOnly(true).secure(true)
                    .path("/").maxAge(0).sameSite("Strict").build();
            response.header(HttpHeaders.SET_COOKIE, cookie.toString());
        }
        return response;
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<String> resetPasswordLinkClicked(@Valid @RequestBody RequestPasswordResetDto body) {
        requestPasswordResetUseCase.execute(body);
        return ResponseEntity.ok("We sent you a password reset link.");
    }
}
