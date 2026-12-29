# Admin workspace

An activated user with a global staff role can open **Settings → Administration** or visit `/admin`. The console opens a permitted page and shows tools for the operator’s roles. Company selection and memberships are independent. The **Members** tab below covers company memberships.

See [Admin members and delegated access](admin-members.md) for the role matrix, V34 deployment, first access manager setup and staff workflow.

## Deployment and sign-in

1. Configure the [authenticator key](two-factor.md#deployment) consistently across replicas. Apply Flyway V27 and V28 with the backend. V27 marks existing sessions as unverified. V28 creates the separate platform audit table. Drain older backend versions before opening the console because their authorization checks accept password-only sessions.
2. Enroll through **Settings → Password & authentication**. Sign out and sign back in with an authenticator code. A recovery code permits normal account recovery. Replace a lost authenticator through settings, then sign in again.
3. Search by email, phone, name, public ID or UUID. Check the public ID before selecting a matching name. Use **Back to users** to retain filters and pagination. Leaving the workspace clears the in-memory results and filters. Archived records remain identifiable as deleted.

## Dashboard

Deploy the backend through Flyway V33 before enabling the dashboard charts. V33 indexes subscription audit history. Open **Dashboard** at `/admin/dashboard`. Pick 7, 30 or 90 days, or apply an inclusive UTC date range of up to 366 days through today. The comparison covers the same number of calendar days immediately before the selection. Today includes only data received so far. A change from zero to a positive value displays **New**.

The dashboard groups 1–31 days by day, 32–120 days by week, and 121–366 days by month. Groups start on the selected date, and the final group can be shorter. The dashed lines use the same group lengths shifted back by the full range. Hover over a point or focus a chart and use the arrow keys to compare exact dates, values and percentage changes.

- **Revenue overview** and **Transactions** show totals within each group. Choose a currency for all monetary values. The selector keeps original currencies separate. Switch **Volume** to **Count** for all transactions across currencies.
- **Customer growth** and **Subscription health** show snapshots at the end of each group. The dashed line over the stacked bars shows the previous combined total of active, canceled and past-due subscriptions.
- **Active subscriptions by plan** shows the final snapshot. Its legend includes each plan’s share and previous count. KPI sparklines use the same groups as the charts and appear when there are at least two points.

| Metric | How to read it |
| --- | --- |
| New and active companies | Companies created during the range, and companies still open at its end. |
| Paying companies | Distinct companies with an active subscription at a positive price at period end. |
| Subscription counts and plans | Status at period end. Plan shares use all active subscriptions, including free plans. Scheduled cancellations remain active until cancellation takes effect. |
| Monthly recurring revenue | Active list prices normalized by interval and interval count. Annual multipliers are 365 for daily, 52 for weekly, 12 for monthly and 1 for annual billing. Totals are rounded once per currency to the nearest minor unit. |
| Subscription revenue | Amount paid on paid invoices by Stripe payment date. Older invoices without a payment timestamp use invoice creation time. |
| Failed payments | Invoices by first observed payment failure. Retries on the same invoice count once. V31 retains previously recorded open failures. Earlier failures already cleared by successful payment cannot be recovered locally. |
| Transaction count and volume | Count includes all statuses by transaction creation time. Volume adds the absolute amounts of completed credits and debits, including refunds. Each currency is shown separately. |
| Declines, refunds and disputes | Declined authorizations, completed card refunds and disputes by their respective creation times. |

Historical subscription snapshots use the previous status and price from the first subsequent audit change for each field. Where history is missing, the report uses the stored price and status and treats a later cancellation as previously active. Older figures can therefore be approximate. Plan labels use current names. The report uses local data and makes no live Stripe calls.

## Operations

Open **Operations** at `/admin/operations` or follow the critical alert banner from any admin page. The console checks once a minute while open. Alerts appear in the console. No external notification destination is configured.

| Alert | What to check |
| --- | --- |
| Stripe processing failure in the last 15 minutes | Find the signed event ID and type in the error history. Compare delivery attempts in Stripe. Each failed processing attempt has its own timestamp and exception category. A later successful retry leaves the history intact. |
| Latest job failed or a run failed in the last 15 minutes | Check the latest start and completion, failed run count and last failure. A batch that catches one or more item errors counts as one failed run. Successful retries preserve the last failure details. |
| Job running for over 15 minutes | Check worker logs for a long batch or interrupted process. A newer run replaces the displayed execution. |
| Queue depth unavailable | Check connectivity and RabbitMQ queue declarations. Unavailable counts are shown separately from empty queues. |
| Failed deliveries | Inspect the dead-letter queue and follow the [email recovery procedure](email-delivery.md). |
| Email backlog | At least 100 messages are waiting across the outbox and delivery queue, or the oldest outbox row is over 15 minutes old. Pending retries are a subset of the outbox. Queue depths count ready messages and exclude deliveries already in flight. |

The monitor records job and webhook failures from deployment onward. It excludes unverified webhook payloads, exception messages and email contents. Check application logs if the database was unavailable when a failure occurred.

## Investigate a company

Open **Companies** at `/admin/companies`. Search for a company name, ID, Stripe Connect reference or owner. When names match, compare the company UUID and owner public ID. The status filter distinguishes open and deleted companies. **Open** describes the local record. Check Stripe and the resource limits separately to understand access.

- **Overview** shows masked contact details, owner, dates and Stripe onboarding. Refresh the Stripe status independently. Deleted companies retain their local history and skip live Stripe and capacity checks.
- **Members** links each membership to its user. A user’s details show their companies and roles. Use the membership ID for the relationship and the user ID for the person.
- **Invitations** shows the current status and any prior capacity block. A pending invitation does not reserve a seat. Compare the block timestamp with the current member usage before advising a retry.
- **Subscriptions** identifies the billing user, price, dates, scheduled changes and eligibility. Exactly one active or trial subscription must cover the current UTC instant. The start is inclusive and the end exclusive. An open-ended subscription has no expiry. A scheduled cancellation preserves access through the period.
- **Invoices** shows invoice totals and balances without payment or document links. **Activity** shows the actor, action, resource ID and time. Names, field changes and metadata are omitted from this history because they can contain sensitive data.

The [limit checker](account-resource-limits.md) evaluates adding one unit of each resource. A full allocation blocks additions. A missing or ambiguous subscription, missing limit or invalid value also blocks additions and shows a separate explanation. Members and cardholders use the same limit value and separate counters. Subscription overrides take precedence over plan values.

Use **Global search** (⌘K or Ctrl+K) to search by user or company details, exact invitation email, internal UUID, or Stripe account, customer, subscription or invoice ID. Text searches return up to five matches per type. An exact relationship or billing result opens that record within its company. Choose **Show all records** to return to the whole tab.

## Investigate financial activity

Apply Flyway V29 before deploying the financial console. The migration adds three PostgreSQL views and a nullable invoice payment failure timestamp. Use **Companies → Finance** to start with one company, or choose a directory in the sidebar for a platform-wide investigation. Check the company ID before following a record. **Show all records** clears the scope. Refresh the page data after a provider update.

- **Wallets** shows the stored available balance and links to the wallet’s cards, transactions, authorizations, transfers and disputes. **Bank accounts** links to withdrawals with a saved destination. Archived resources retain their local history.
- **Cards** and **Cardholders** show the user, spending limits and card relationships. Follow a card to its replacement or financial history. Card and bank numbers are limited to the last four digits.
- **Authorizations** supports separate decision and lifecycle filters. For a decline, choose **Declined**, open the record and check the reason, card and wallet. The reason can be absent on older records.
- **Transactions** shows the signed amount and original merchant amount when known. Open a purchase and follow **Financial activity** to see captures, refunds, reversals and disputes sharing its authorization. A refund may belong to a group of captures. Never attribute it to a specific purchase by amount or merchant alone. Unlinked refunds remain searchable on the card. New signed Issuing refund events use their Treasury received credit. This deployment does not import historical Stripe data.
- **Disputes** shows the purchase, reason, decision, funds status and resolution time. The timeline includes draft and submission events recorded against the purchase. Evidence remains private.
- **Transfers** covers incoming and outgoing bank movements and saved withdrawal requests. Open a returned withdrawal to compare the positive requested amount with the signed transaction, provider references, destination and recorded events. A command joins a transaction only by wallet and Stripe transfer ID. The console omits request keys, free-text descriptions and bank routing details.

**Financial activity** combines current source records at their event time with recorded audit transitions. For older data, some transitions may be unavailable. A missing event does not establish that money did or did not move.

### Review queues

**Action required** lists outstanding withdrawals, disputes needing attention, pending replacements and unpaid invoices with failure evidence. For older invoices, an open invoice on a past-due or unpaid subscription also qualifies. The owner is the company contact. The queue is single-operator and read-only. Entries leave when the underlying condition clears.

**Reconciliation** narrows the queue to uncertain withdrawals at least 23 hours old, mismatched amounts or currencies and dispute requests marked for provider review. Check the saved command ID, connected account, financial account, destination and events against Stripe. Do not start a new withdrawal to retry an uncertain request. See [outbound transfer retries](outbound-transfer-retries.md) and [dispute review](card-disputes.md). Neither queue sends a payment, changes a case or acknowledges a provider outcome.

## Billing and product management

Use **All subscriptions** or **All invoices** to search across companies. Search by company name, local UUID or Stripe reference. Subscriptions also match plan names and invoices match invoice numbers. Filter by status and inclusive creation dates. Open a row to review the company and billing references. The company tabs link to the same details.

### Investigate a payment

1. Open a failed billing entry in **Action required**. Compare the balance, first recorded failure, subscription status and Stripe reference. An open invoice alone does not establish a payment failure. Older invoices may have unknown balances.
2. Check the subscription, its billing user and the other invoices. Confirm the customer authorized a retry and the amount is correct. **Retry payment** can charge the saved payment method. Only the latest open invoice with a known positive balance on a single paid subscription in payment recovery qualifies.
3. Review the amount and target, select a reason and verify with a password and authenticator code. The backend checks the local record and live Stripe subscription, invoice, currency and remaining amount. A submitted retry returns 202. Refresh after the [invoice webhook](invoices.md) confirms the outcome.

### Manage subscriptions and capacity

Local free subscriptions have no Stripe scheduling actions. For an eligible Stripe subscription, choose a lower recurring price or an eligible interval change for the next period. Review current usage against the proposed limits. You can also cancel at period end, restore renewal or remove an existing scheduled change. Remove a conflicting schedule before scheduling another change. Immediate paid upgrades remain in customer checkout.

The usage bars show the current company decision. The override editor shows the selected subscription's inherited, override and resulting values. Clear a field to restore inheritance. An existing resource can remain above a reduced limit. Further additions are blocked until space is available. The [limit checker](account-resource-limits.md) evaluates each resource separately.

### Configure the catalog

1. In **Entitlements**, create definitions with a stable key, category and description. An assigned definition cannot be deleted. Resource limits use nonnegative whole numbers. Zero permits no additions.
2. In **Plans and prices**, create a draft, open it and add recurring prices in minor units. Check the formatted price, currency and interval. The first active price becomes the default. Change an amount by adding a price, switching the default and deactivating the previous price when appropriate. Existing subscriptions retain their agreed price. Free pricing is protected.
3. Set the plan's entitlements. Review the linked subscriptions before changing a published plan. Clearing an assignment removes the inherited value for every subscription without an override. Publish the draft when the default price and limits are ready.
4. Use the subscription editor for a one-company exception. If another operator changed the assignments or inherited values, refresh and review the new values before saving.

Every catalog and billing write requires fresh verification. The console records the selected reason with the platform audit event. A provider timeout or local commit failure can leave Stripe and Jexis out of sync. For an unconfirmed outcome, compare Stripe and the action history before retrying. Check for an existing product, price or schedule after a partial provider failure.

Deploy the backend and frontend together. No migration beyond V30 is needed. Verify Stripe-backed writes and signed webhook delivery in test mode before production use.

## Administrative actions

Apply Flyway V30 and upgrade every backend replica before using suspension. Older versions can still issue sessions to suspended users. Existing users start with suspension off.

On a user or card detail page, check the target ID, review the impact and select a reason. Confirm with a fresh authenticator code and password. Each verification authorizes one request for that action, target and reason.

- **Revoke all sessions** signs the customer out on every device and clears pending sign-in challenges. They can sign in again immediately.
- **Suspend user** also blocks new sign-ins and refreshes across all companies. **Reactivate user** restores sign-in eligibility. Previous sessions stay revoked and email verification is independent. These controls apply to customer accounts. Global admins and moderators are excluded. Manage cards and transfers separately.
- **Freeze card** sends an inactive status to Stripe for one active card. Existing authorizations may still settle. Company users with permission to manage the card can unfreeze it. If the result is unconfirmed, check the connected account in Stripe before retrying. Refresh the card after webhook synchronization.
- **Administrative action history** shows these actions on the affected record, including the operator, time, reason and outcome. An unconfirmed entry describes the original request. Check the current card status for later changes.

## Policy inventory

All API paths below are relative to `/api`. The current session, activation, enrolled factor and roles come from the database for each request. Token refresh preserves the original session verification. Setup, factor replacement, disabling 2FA and regenerating recovery codes clear that verification. `USER` and `MODERATOR` have no global grants. [AdminAuthorization](../backend/src/main/java/com/jexis/jexis_backend/admin/AdminAuthorization.java) combines explicit grants. New enum values require an explicit assignment.

| Operation | Required global permission |
| --- | --- |
| `GET /admin/permissions` | `admin.console.access` |
| `GET /admin/analytics` | `admin.analytics.read` |
| `GET /admin/operations` and `GET /admin/operations/webhook-failures` | `admin.operations.read` |
| `POST /admin/users/{userId}/revoke-sessions` | `admin.sessions.revoke` |
| `POST /admin/users/{userId}/suspend` | `admin.users.suspend` |
| `POST /admin/users/{userId}/reactivate` | `admin.users.reactivate` |
| `POST /admin/accounts/{accountId}/cards/{cardId}/freeze` | `admin.cards.freeze` |
| `GET /admin/actions/{targetId}` | `admin.actions.read` |
| User directory and details | `admin.users.read` |
| Create a user with only the `USER` role | `admin.users.create` |
| [Support queues and assignment](support.md) | `admin.tickets.queue` and `admin.tickets.claim` |
| Assigned conversations, replies and status changes | `admin.tickets.read`, `admin.tickets.reply` and `admin.tickets.status` |
| Staff roster, member details and permission matrix | `admin.staff.read` |
| Staff access history | `admin.staff.history.read` |
| Exact candidate lookup and staff role changes | `admin.staff.manage` and fresh verification for changes |
| Edit or delete another user | `admin.users.edit` or `admin.users.delete` respectively |
| Set a user password through the admin API | `admin.users.password` |
| Company directory, details, Stripe status and limits | `admin.companies.read` |
| Memberships and invitations | `admin.members.read` |
| Company activity | `admin.companies.history.read` |
| Global search | `admin.console.access` plus each result type’s read permission and company access for company records |
| Wallets, external accounts and cardholders | `admin.wallets.read`, `admin.external-accounts.read`, `admin.cardholders.read` |
| Cards, transactions and authorizations, including shared and member resources | `admin.cards.read`, `admin.transactions.read`, `admin.authorizations.read` respectively |
| Disputes, including status, quote, card and member history | `admin.disputes.read` |
| Transfers and saved requests | `admin.transfers.read` |
| Combined financial activity | `admin.financial-activity.read` |
| Action required and reconciliation | `admin.action-required.read` and `admin.reconciliation.read` respectively |
| Dispute draft or submission | `admin.disputes.submit` |
| Retry an invoice payment | `admin.invoices.retry` |
| Review available changes and manage subscription schedules | `admin.subscriptions.write` |
| Invoice and subscription directories | `admin.invoices.read` and `admin.subscriptions.read` respectively |
| Plans and prices | `admin.plans.read` for reads and `admin.plans.write` for changes |
| Entitlements including plan and subscription assignments | `admin.entitlements.read` for reads and `admin.entitlements.write` for changes |

Shared endpoints check existing customer permissions first. Financial overrides on shared customer routes and the legacy invoice and subscription lists also require global `ADMIN`. Customer changes cannot target staff identities. Self-service, card ownership and company management continue under their own rules. A global read grant cannot reveal card secrets. User creation, password changes and deletion require [step-up verification](two-factor.md#sensitive-actions) for administrators.

## API and audit

`GET /admin/permissions` returns an array of permission strings. Authentication failures return 401. Missing global grants or inactive users receive 403. Eligible operators may receive `ADMIN_2FA_SETUP_REQUIRED` or `ADMIN_2FA_LOGIN_REQUIRED`. Handle `STEP_UP_REQUIRED` separately.

`GET /admin/users` accepts one-based `page`, `pageSize` (1–100), `role`, `isActivated`, `sortBy` and `sortDirection`. The default is newest first, with UUID breaking ties. The console sends up to 320 characters of search text as URL-encoded UTF-8 in `X-Jexis-Search`. The header takes precedence over the existing `search` query parameter. Keep search terms, headers and request bodies out of access logs. Responses contain `items`, `page`, `pageSize`, `total` and `pages`. `GET /admin/users/{id}` uses the internal UUID. Contact details are masked in both responses.

The following read endpoints use the same private search header and pagination conventions where applicable.

| GET path | Scope and filters |
| --- | --- |
| `/admin/analytics` | Optional ISO dates `from` and `to`, defaulting to the last 30 days. Returns `granularity` and the `current` and `previous` periods. Each period includes an aligned `series` array with inclusive dates. Monetary values use minor units keyed by currency. |
| `/admin/operations` | Live alerts, recent failure count, scheduled jobs, outbox and RabbitMQ depths. |
| `/admin/operations/webhook-failures` | Newest first with one-based `page` and `pageSize` (1–100). |
| `/admin/accounts` | Optional `isDeleted`, `sortBy` and `sortDirection`. Includes archived companies by default. |
| `/admin/accounts/{accountId}` | Masked details and owner |
| `/admin/accounts/{accountId}/onboarding` | Current Stripe status and external account requirement |
| `/admin/accounts/{accountId}/limits` | One decision per resource with usage, limit, remaining capacity, source and reason |
| `/admin/members` | Exact `accountId`, `userId` and `recordId` filters combine with role and search |
| `/admin/accounts/{accountId}/invitations` | Email search or exact `recordId` |
| `/admin/accounts/{accountId}/subscriptions`, `/admin/accounts/{accountId}/invoices` | Company history or exact `recordId` |
| `/admin/billing/subscriptions` | Optional `accountId`, `recordId`, `planId`, `status`, `from`, `to` and private search |
| `/admin/billing/invoices` | Optional `accountId`, `recordId`, `subscriptionId`, `status`, `from`, `to` and private search |
| `/admin/accounts/{accountId}/subscriptions/{id}/options` | Eligible recurring prices for a future change |
| `/admin/accounts/{accountId}/activity` | Company events, newest first |
| `/admin/search` | Requires 2–320 characters in `X-Jexis-Search`. Returns a bounded array of masked summaries. |

Billing commands use `POST /admin/accounts/{accountId}/subscriptions/{id}/schedule` or `POST /admin/accounts/{accountId}/invoices/{id}/retry`. Pass the reason as a query parameter. Schedule operations are `SCHEDULE`, `RELEASE`, `CANCEL` and `RENEW`. Include the displayed price ID, update time, period end and schedule ID, plus the next price ID when applicable. Invoice retries require the subscription ID, remaining minor units and currency. The proof covers the resolved target, request body and reason.

All financial directories accept exact `accountId` and `recordId` filters. Details use the same masked response with `recordId` set. A mismatched scope returns an empty page. Search uses the private header and matches literal text. Admin authorizations and subscriptions now use one-based request and response pages. Clients that sent page zero must send page one. Customer endpoints keep their existing pagination.

| GET path | Additional filters |
| --- | --- |
| `/admin/wallets`, `/admin/external-accounts`, `/admin/card-holders` | Bank `isDefault` or cardholder `status` where applicable |
| `/admin/cards` | `walletId`, `cardHolderId`, `status`, `brand`, `type` |
| `/admin/transactions` | `walletId`, `cardId`, `authorizationId`, `status`, `direction`, `type` |
| `/admin/authorizations` | `walletId`, `cardId`, `approved`, `status` |
| `/admin/disputes` | `walletId`, `transactionId`, `status`, `reason` |
| `/admin/transfers` | `walletId`, `transactionId`, `externalAccountId`, `status`, `type` |
| `/admin/financial-activity` | `accountId`, `recordId`, `walletId`, `cardId`, `authorizationId`, `transactionId`, `commandId` |
| `/admin/action-required`, `/admin/reconciliation` | `accountId` and `issue`, oldest first by default |

The global policy records an event in `admin_audit_events` for each evaluated administrative request. The response's `X-Request-Id` identifies the event. It records actor, permission, controller operation, available target and company IDs, UTC instant, outcome and a reason code. The writer runs in a separate transaction after the protected operation returns or throws. An accepted asynchronous operation is recorded as accepted. A challenge, denial or failed change is distinguishable from success. PostgreSQL rejects updates, deletes and truncation. Requests rejected before method security, such as missing credentials or malformed bodies, do not reach this audit. Company activity remains in the [company audit log](audit-logs.md).
