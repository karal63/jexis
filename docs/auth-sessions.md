# Authentication sessions

Signup and completed login create one database-backed session per device/login.
For [two-factor authentication](two-factor.md), password verification alone creates
a short-lived challenge. Session creation waits for the second factor. Both JWTs
contain its `sid`, a random `jti`, and an explicit `token_use`. Only a SHA-256 hash
of the current refresh token is stored in `auth_sessions`; raw tokens are never
persisted or logged. Access tokens last 15 minutes. Refresh tokens last 30 days,
with a new 30-day expiration after each successful rotation.

`POST /api/auth/refresh` verifies the JWT signature/expiration and applies the
existing refresh rate limits before database work. It locks the active user's
row, verifies the session and current token hash, and commits the replacement
hash before returning new cookies. Concurrent refreshes, login, logout, password
changes and deletion use the same user lock to serialize session changes.

A repeated, previously valid refresh token returns `401 INVALID_RT` and revokes
that session, including its latest token pair. Other devices remain signed in.
The revocation commits even though the request returns an authentication error.
Missing, malformed, expired and unregistered refresh tokens also return 401.

Every authenticated request checks the session and non-deleted user in the
database. Roles and activation state come from the current database state.
Revocation therefore invalidates access tokens on subsequent requests immediately,
without waiting for their 15-minute expiry. Requests already executing are not
canceled. Authentication requires database availability; it does not fall back to
trusting an unchecked JWT or an HTTP session.

`POST /api/auth/logout` revokes the current device's session and expires both
cookies. The existing GET route remains available for client compatibility;
new clients should use POST. Logout can use a valid access cookie if the refresh
cookie is missing or invalid, and is harmless when both are absent.

Password changes, including the public password-reset flow, revoke all of the
user's sessions. User deletion atomically revokes all sessions, soft-deletes the
user and removes memberships by **user ID**. This fixes the former call that
passed a user ID to a method expecting a membership ID.

## Managing sessions

Settings → Sessions lists browser logins. Multiple profiles or browsers on one
physical device can each have a session. Flyway V20 adds nullable metadata so
existing sessions remain valid. Login and signup parse a bounded User-Agent
into browser, operating system and device type using ua-parser. Older sessions
get labels on their first foreground request. These are unverified display hints.
The session table stores no raw User-Agent, IP address or location.

* `GET /api/me/sessions` returns the authenticated user's unexpired, unrevoked
  sessions. The verified access token identifies the current session, listed
  first. Others are ordered by last activity, falling back to sign-in time.
* `DELETE /api/me/sessions/{id}` revokes a single owned session. Unknown,
  foreign and previously revoked IDs also return 204. Revoking the current
  session clears both cookies.
* `DELETE /api/me/sessions` revokes all sessions for the authenticated user,
  including the current one, clears both cookies and returns 204.

Both DELETE routes require `X-Jexis-Action: revoke-session` as a CSRF defense.
Keep credentialed CORS restricted to trusted origins. Revocation uses the same
user lock as refresh. The existing AUTH logger records management actions by
user ID without session identifiers or credentials.

Activity means an authenticated request, sampled at most once every five
minutes. Clients can mark polling from hidden or idle tabs with
`X-Jexis-Activity: background` to skip this write. Activity never extends
expiry or participates in authentication.

## Deployment and client behavior

Flyway applies `V20__session_management.sql` automatically. Users with existing
database-backed sessions stay signed in. Only the original V5 rollout required
users with unregistered, pre-V5 tokens to sign in again.

The frontend shares an in-flight refresh within a store and serializes refreshes
between tabs where Web Locks are available. Successful logout and logout
everywhere clear cached resources and notify other open tabs via BroadcastChannel.
Without BroadcastChannel, other tabs detect revocation on their next authenticated
request, as do remote devices. Hidden tabs and pages without an interaction in
the last minute mark requests as background.

Clients must serialize refresh requests for a session, including requests
from multiple tabs. Do not automatically replay an old refresh request after an
uncertain network failure: token reuse intentionally signs that session out.
On a refresh 401, clear client authentication state and return to login.
Cookies retain their existing Secure, HttpOnly, SameSite=Strict settings and paths.

Expired/revoked session rows are retained. They may be purged periodically once
their `expires_at` has passed; removing an unexpired session also revokes it. No
cleanup worker is enabled by this change.

## Verification

The ordinary test suite exercises session HTTP behavior and concurrent refreshes
with H2:

```bash
./backend/gradlew -p backend test bootJar
```

Run the same session tests against a dedicated **disposable PostgreSQL database**
with the following command. This suite uses Hibernate create-drop and must never
point at application data:

```bash
TEST_AUTH_DATABASE_URL=jdbc:postgresql://localhost:5432/disposable_auth_tests \
TEST_AUTH_DATABASE_USERNAME=test_user TEST_AUTH_DATABASE_PASSWORD=test_password \
./backend/gradlew -p backend test --tests '*AuthSessionIntegrationTest' --rerun-tasks
```

The existing `migrationTest` task checks Flyway upgrades, preservation of existing
users, session persistence and entity mapping against PostgreSQL in isolated schemas.

Password reset uses the same nonblank, 8–128 character password policy as signup
and administrator password changes. A conditional database update claims only an
unused, unexpired reset token. Token consumption, password replacement and session
revocation commit in one transaction, so concurrent redemption has one winner and
a failed reset leaves the token available for retry.
