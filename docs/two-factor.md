# Two-factor authentication

## Deployment

Generate a separate key once per environment with `openssl rand -base64 32`.
Set `MFA_ENCRYPTION_KEY` in the private environment file for that deployment.
All replicas serving a database must use the same key. Keep a protected backup
separate from database backups. Replacing the key without re-encrypting the
stored secrets will prevent authenticator verification. The format includes a
version byte for future migrations. Automatic key rotation is not implemented.

Flyway V25 adds the factor, recovery code and challenge tables plus a nullable
`auth_sessions.recovery_until`. Existing users start with 2FA off. Deploy the
frontend and backend together. Drain older backend instances before allowing
enrollment because they can still create password-only sessions.

Keep credentials, cookies, QR data, challenge responses, verification codes
and the `X-Jexis-Proof` header out of request logs and analytics. Use HTTPS
and retain the existing trusted-origin restrictions. The challenge cookie is
scoped to `/api/auth/2fa/verify`.

## Setup and recovery

Open **Settings → Password & authentication**. Confirm the current password,
scan the QR code or enter the setup key, and submit the six-digit code.
The client renders the QR code locally. Each encrypted TOTP secret uses
AES-256-GCM with a fresh nonce and the user ID as authenticated data.
A pending setup expires after five minutes. The previous authenticator stays
active until confirmation succeeds.

Save the ten single-use recovery codes when displayed. Each contains 80 random
bits. Only hashes are stored. If the device is lost, enter a recovery code
after the password at sign-in. Jexis queues an email notification and directs
the user to settings. For ten minutes the recovered session can start replacing
the authenticator with the current password. Otherwise replacement requires
both password and current authenticator. Regenerating codes and disabling 2FA
always require both. A completed change revokes other sessions, pending
challenges and all old codes. Password reset preserves the authenticator and
revokes all sessions and challenges. There is no email-only factor reset.

## Client contract

Paths are relative to `/api`. All 2FA POSTs below require
`X-Jexis-Action: two-factor`. Setup, confirmation and management use the
current authenticated session. Keep credentials and returned secrets outside
Redux and persistent storage.

| Request | Behavior |
| --- | --- |
| GET /me/2fa | Returns enabled state, activation date, remaining code count and recovery window status |
| POST /me/2fa/setup | Takes password and, when needed, code. Returns challengeId, URI and manual key |
| POST /me/2fa/confirm | Takes challengeId and code. Activates the authenticator and returns fresh codes |
| POST /me/2fa/recovery-codes | Takes password and code. Replaces all recovery codes |
| POST /me/2fa/disable | Takes password and code. Removes the factor and recovery codes |
| POST /auth/2fa/verify | Takes method (TOTP or RECOVERY_CODE) and code. Requires the temporary challenge cookie |
| POST /me/2fa/step-up | Takes challengeId, code and password when requested. Returns a one-use proof |

For enrolled users, the usual login endpoint returns 202 with `MFA_REQUIRED`
and a secure HttpOnly cookie after password verification. The verification
endpoint creates the normal session and clears that cookie. A challenge lasts
five minutes and allows five attempts. A successful TOTP time step cannot be
used again, including across sessions and operations. Wait for the next code
if an action follows immediately after login. Verification accepts one
adjacent 30-second step in either direction. See [rate limits](rate-limiting.md).

## Global administrators

[Admin workspace access](admin-workspace.md) requires an activated operator and
a session created by signing in with an authenticator code. A password-only
session, a recovery code or enrollment alone cannot grant administrative access.
Global user creation also requires a fresh password and authenticator code.

## Team visibility

Account admins and owners can see each member's 2FA status in the Team
directory and member overview. `GET /accounts/{id}/members` includes the
boolean `twoFactorEnabled` on each member. `GET /accounts/{id}/members/{memberId}`
includes the same field only for admins and owners of that account. The field
is omitted for ordinary members. A pending initial setup counts as disabled
until the user confirms the authenticator.

## Sensitive actions

For enrolled users the server checks existing permissions and requires a fresh
authenticator code for card key issuance, card limit edits, bank management
and onboarding links, payout bank completion and outbound transfers. Account
or user deletion and password change requests also require the current password.
The public password recovery route retains its existing email token flow.

A protected request returns 403 with `STEP_UP_REQUIRED`, a purpose, a challenge
ID and a password requirement. The client verifies, then repeats the same
request once with `X-Jexis-Proof`, preserving the idempotency key. Approval is
bound to the user, session, controller method and resolved arguments, including
the target account, setup intent, amount and destination where applicable.
Permissions are checked again. The database consumes the proof before invoking
the operation. If an external operation fails, check its outcome before
retrying and preserve the original idempotency key. A new approval is required.
