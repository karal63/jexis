# Admin workspace

An activated user with the global `ADMIN` role can open **Settings → Administration** or visit `/admin`. Company selection and membership are independent of this workspace. The initial console supports read-only user investigations. No new staff roles are introduced.

## Deployment and sign-in

1. Configure the [authenticator key](two-factor.md#deployment) consistently across replicas. Apply Flyway V27 and V28 with the backend. V27 marks existing sessions as unverified. V28 creates the separate platform audit table. Drain older backend versions before opening the console because their authorization checks accept password-only sessions.
2. Enroll through **Settings → Password & authentication**. Sign out and sign back in with an authenticator code. A recovery code permits normal account recovery. Replace a lost authenticator through settings, then sign in again.
3. Search by email, phone, name, public ID or UUID. Check the public ID before selecting a matching name. Use **Back to users** to retain filters and pagination. Leaving the workspace clears the in-memory results and filters. Archived records remain identifiable as deleted.

## Policy inventory

All API paths below are relative to `/api`. The current session, activation, enrolled factor and roles come from the database for each request. Token refresh preserves the original session verification. Setup, factor replacement, disabling 2FA and regenerating recovery codes clear that verification. `USER` and `MODERATOR` have no global grants. [AdminAuthorization](../backend/src/main/java/com/jexis/jexis_backend/admin/AdminAuthorization.java) combines explicit grants. New enum values require an explicit assignment.

| Operation | Required global permission |
| --- | --- |
| `GET /admin/permissions` | `admin.console.access` |
| User directory and details | `admin.users.read` |
| Create a user | `admin.users.create` plus `admin.staff.manage` for any role beyond `USER` |
| Edit or delete another user | `admin.users.edit` or `admin.users.delete` respectively |
| Set a user password through the admin API | `admin.users.password` |
| Accounts and members | `admin.companies.read` and `admin.members.read` respectively |
| Wallets, external accounts and cardholders | `admin.wallets.read`, `admin.external-accounts.read`, `admin.cardholders.read` |
| Cards, transactions and authorizations, including shared and member resources | `admin.cards.read`, `admin.transactions.read`, `admin.authorizations.read` respectively |
| Disputes, including status, quote, card and member history | `admin.disputes.read` |
| Dispute draft or submission | `admin.disputes.submit` |
| Invoice and subscription directories | `admin.invoices.read` and `admin.subscriptions.read` respectively |
| Plans and prices | `admin.plans.read` for reads and `admin.plans.write` for changes |
| Entitlements including plan and subscription assignments | `admin.entitlements.read` for reads and `admin.entitlements.write` for changes |

Shared endpoints check existing customer permissions first. Self-service, card ownership and company management continue under their own rules. A global read grant cannot reveal card secrets. User creation, password changes and deletion require [step-up verification](two-factor.md#sensitive-actions) for administrators.

## API and audit

`GET /admin/permissions` returns an array of permission strings. Authentication failures return 401. Missing global grants or inactive users receive 403. Eligible operators may receive `ADMIN_2FA_SETUP_REQUIRED` or `ADMIN_2FA_LOGIN_REQUIRED`. Handle `STEP_UP_REQUIRED` separately.

`GET /admin/users` accepts one-based `page`, `pageSize` (1–100), `role`, `isActivated`, `sortBy` and `sortDirection`. The default is newest first, with UUID breaking ties. The console sends up to 320 characters of search text as URL-encoded UTF-8 in `X-Jexis-Search`. The header takes precedence over the existing `search` query parameter. Keep search terms, headers and request bodies out of access logs. Responses contain `items`, `page`, `pageSize`, `total` and `pages`. `GET /admin/users/{id}` uses the internal UUID. Contact details are masked in both responses.

The global policy records an event in `admin_audit_events` for each evaluated administrative request. The response's `X-Request-Id` identifies the event. It records actor, permission, controller operation, available target and company IDs, UTC instant, outcome and a reason code. The writer runs in a separate transaction after the protected operation returns or throws. An accepted asynchronous operation is recorded as accepted. A challenge, denial or failed change is distinguishable from success. PostgreSQL rejects updates, deletes and truncation. Requests rejected before method security, such as missing credentials or malformed bodies, do not reach this audit. Company activity remains in the [company audit log](audit-logs.md).
