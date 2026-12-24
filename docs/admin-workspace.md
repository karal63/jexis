# Admin workspace

An activated user with the global `ADMIN` role can open **Settings → Administration** or visit `/admin`. Company selection and membership are independent of this workspace. The console supports read-only investigations across users and companies.

## Deployment and sign-in

1. Configure the [authenticator key](two-factor.md#deployment) consistently across replicas. Apply Flyway V27 and V28 with the backend. V27 marks existing sessions as unverified. V28 creates the separate platform audit table. Drain older backend versions before opening the console because their authorization checks accept password-only sessions.
2. Enroll through **Settings → Password & authentication**. Sign out and sign back in with an authenticator code. A recovery code permits normal account recovery. Replace a lost authenticator through settings, then sign in again.
3. Search by email, phone, name, public ID or UUID. Check the public ID before selecting a matching name. Use **Back to users** to retain filters and pagination. Leaving the workspace clears the in-memory results and filters. Archived records remain identifiable as deleted.

## Investigate a company

Open **Companies** at `/admin/companies`. Search for a company name, ID, Stripe Connect reference or owner. When names match, compare the company UUID and owner public ID. The status filter distinguishes open and deleted companies. **Open** describes the local record. Check Stripe and the resource limits separately to understand access.

- **Overview** shows masked contact details, owner, dates and Stripe onboarding. Refresh the Stripe status independently. Deleted companies retain their local history and skip live Stripe and capacity checks.
- **Members** links each membership to its user. A user’s details show their companies and roles. Use the membership ID for the relationship and the user ID for the person.
- **Invitations** shows the current status and any prior capacity block. A pending invitation does not reserve a seat. Compare the block timestamp with the current member usage before advising a retry.
- **Subscriptions** identifies the billing user, price, dates, scheduled changes and eligibility. Exactly one active or trial subscription must cover the current UTC instant. The start is inclusive and the end exclusive. An open-ended subscription has no expiry. A scheduled cancellation preserves access through the period.
- **Invoices** shows invoice totals and balances without payment or document links. **Activity** shows the actor, action, resource ID and time. Names, field changes and metadata are omitted from this history because they can contain sensitive data.

The [limit checker](account-resource-limits.md) evaluates adding one unit of each resource. A full allocation blocks additions. A missing or ambiguous subscription, missing limit or invalid value also blocks additions and shows a separate explanation. Members and cardholders use the same limit value and separate counters. Subscription overrides take precedence over plan values.

Use **Global search** (⌘K or Ctrl+K) to search by user or company details, exact invitation email, internal UUID, or Stripe account, customer, subscription or invoice ID. Text searches return up to five matches per type. An exact relationship or billing result opens that record within its company. Choose **Show all records** to return to the whole tab.

## Policy inventory

All API paths below are relative to `/api`. The current session, activation, enrolled factor and roles come from the database for each request. Token refresh preserves the original session verification. Setup, factor replacement, disabling 2FA and regenerating recovery codes clear that verification. `USER` and `MODERATOR` have no global grants. [AdminAuthorization](../backend/src/main/java/com/jexis/jexis_backend/admin/AdminAuthorization.java) combines explicit grants. New enum values require an explicit assignment.

| Operation | Required global permission |
| --- | --- |
| `GET /admin/permissions` | `admin.console.access` |
| User directory and details | `admin.users.read` |
| Create a user | `admin.users.create` plus `admin.staff.manage` for any role beyond `USER` |
| Edit or delete another user | `admin.users.edit` or `admin.users.delete` respectively |
| Set a user password through the admin API | `admin.users.password` |
| Company directory, details, Stripe status and limits | `admin.companies.read` |
| Memberships and invitations | `admin.members.read` |
| Company activity | `admin.companies.history.read` |
| Global search | `admin.console.access` plus each result type’s read permission and company access for company records |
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

The following read endpoints use the same private search header and pagination conventions where applicable.

| GET path | Scope and filters |
| --- | --- |
| `/admin/accounts` | Optional `isDeleted`, `sortBy` and `sortDirection`. Includes archived companies by default. |
| `/admin/accounts/{accountId}` | Masked details and owner |
| `/admin/accounts/{accountId}/onboarding` | Current Stripe status and external account requirement |
| `/admin/accounts/{accountId}/limits` | One decision per resource with usage, limit, remaining capacity, source and reason |
| `/admin/members` | Exact `accountId`, `userId` and `recordId` filters combine with role and search |
| `/admin/accounts/{accountId}/invitations` | Email search or exact `recordId` |
| `/admin/accounts/{accountId}/subscriptions`, `/admin/accounts/{accountId}/invoices` | Company history or exact `recordId` |
| `/admin/accounts/{accountId}/activity` | Company events, newest first |
| `/admin/search` | Requires 2–320 characters in `X-Jexis-Search`. Returns a bounded array of masked summaries. |

The global policy records an event in `admin_audit_events` for each evaluated administrative request. The response's `X-Request-Id` identifies the event. It records actor, permission, controller operation, available target and company IDs, UTC instant, outcome and a reason code. The writer runs in a separate transaction after the protected operation returns or throws. An accepted asynchronous operation is recorded as accepted. A challenge, denial or failed change is distinguishable from success. PostgreSQL rejects updates, deletes and truncation. Requests rejected before method security, such as missing credentials or malformed bodies, do not reach this audit. Company activity remains in the [company audit log](audit-logs.md).
