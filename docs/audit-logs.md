# Company audit logs

Owners and admins can open **Management → Audit logs** in the company workspace.
Select an action to see when it was recorded, who acted, which resource was
affected and what changed. The name filters match the names captured at the
time, even after a member leaves or a wallet is renamed. Use the identifiers
in the drawer to distinguish resources with the same name.

## Membership

History starts when the backend with Flyway V22 is deployed. Existing companies
start with an empty history. No events are inferred from existing records.

| Action | Recorded change |
| --- | --- |
| `MEMBER_ADDED` | No membership to the initial role, including the first owner |
| `MEMBER_ROLE_CHANGED` | Previous role to new role |
| `MEMBER_DISPLAY_NAME_CHANGED` | Previous custom name to new custom name. A null value means the profile name is used. |
| `MEMBER_REMOVED` | Previous role to no membership, including self-removal and user deletion |

The actor ID is the authenticated user's UUID. The resource ID is the membership
UUID. A person who rejoins has a new membership ID. The actor and member names
are captured before edits and removals. When a global administrator deletes a
user without belonging to their company, the actor name comes from the
authenticated principal. Global administrator status alone does not grant
access to company history.

Only committed membership changes appear. Unchanged values and profile edits
outside the company produce no events.

## Employee invitations

V26 adds the `INVITATION` resource. Actions use the prefix `MEMBER_INVITATION_`
with `CREATED`, `RESENT`, `REVOKED`, `DECLINED`, `ACCEPTED`, `EXPIRED` or
`BLOCKED`. The latter records the first capacity denial. Expiration uses a
system actor. The resource name contains a short invitation ID that matches
the [invitation directory](invitations.md). The role is in metadata.
Acceptance also records `MEMBER_ADDED` with the new membership ID.

## Financial activity

Financial history starts with V23. There is no backfill. Stripe events show
when Jexis recorded a change, which can be later than the activity at Stripe.
They have a null actor ID. For example, when a bank account first appears
during a bank list refresh, Stripe is the source of the link event. The user
who opened the list may have had no part in linking the bank.

| Resource | Actions | What to look for |
| --- | --- | --- |
| `WALLET` | `WALLET_CREATED`, `WALLET_RENAMED`, `WALLET_CLOSED` | Name or status change and currency |
| `MEMBER` | `CARDHOLDER_INVITED` | A setup link was issued for this member |
| `CARDHOLDER` | `CARDHOLDER_CREATED`, `CARDHOLDER_UPDATED`, `CARDHOLDER_REMOVED` | Status, limits by interval and a marker for billing address changes |
| `CARD` | `CARD_ISSUED`, `CARD_FROZEN`, `CARD_UNFROZEN`, `CARD_CANCELED`, `CARD_REMOVED`, `CARD_LIMITS_CHANGED` | Masked card, wallet, status and spending limits |
| `CARD` | `CARD_REPLACEMENT_STARTED`, `CARD_REPLACED` | Reason for starting replacement, then the new card ID once issued |
| `BANK_ACCOUNT` | `BANK_ACCOUNT_LINKED`, `BANK_ACCOUNT_REMOVED` | Bank name, last four digits when available and currency |
| `TRANSFER` | `TRANSFER_REQUESTED`, `TRANSFER_REJECTED`, `TRANSFER_CANCEL_REQUESTED` | Withdrawal request, explicit rejection or cancellation request |
| `TRANSFER` | `TRANSFER_PROCESSING`, `TRANSFER_COMPLETED`, `TRANSFER_FAILED`, `TRANSFER_CANCELED`, `TRANSFER_RETURNED`, `TRANSFER_ARRIVAL_CHANGED` | Stripe status or estimated arrival changes for withdrawals and status changes for incoming ACH and wire deposits |

### Following a withdrawal

1. Find the user's `TRANSFER_REQUESTED` event. Its resource ID is the local
   request UUID. A retry of the same request reuses this ID. A Stripe HTTP 400
   records `TRANSFER_REJECTED` against it. A timeout leaves the outcome open.
2. Filter by wallet name and Stripe source. Once Jexis can match the outbound
   transfer to the request, the transaction events include the request UUID
   in `metadata.requestId`. This also works when a webhook arrives first.
3. Use the transaction UUID from these events as `resourceId` to follow later
   changes. A cancellation request and Stripe's confirmation are separate events.

The API returns monetary values as strings in minor units. Use
`metadata.currency` and `metadata.direction` (`DEBIT` or `CREDIT`) to interpret
the transfer amount. The dashboard displays the magnitude with the direction.
Spending limit changes are keyed by interval, for example `limit.daily`.

## Company, subscription and dispute activity

| Resource | Actions | Details |
| --- | --- | --- |
| `ACCOUNT` | `ACCOUNT_CREATED`, `ACCOUNT_UPDATED`, `ACCOUNT_DELETED` | Creation and soft deletion by a user, plus markers for name, address, email and phone changes from Stripe `account.updated`. A deleted company is no longer accessible in the dashboard. |
| `SUBSCRIPTION` | `SUBSCRIPTION_REQUESTED`, `SUBSCRIPTION_CHANGED` | A new checkout or direct request uses its operation ID. Changes to an existing subscription use its subscription ID. Includes the initial free plan, plan, price, status, scheduled changes, cancellation and a payment method change marker. |
| `DISPUTE` | `DISPUTE_DRAFT_REQUESTED`, `DISPUTE_SUBMISSION_REQUESTED`, `DISPUTE_UPDATED` | Follow the purchase UUID from the request through Stripe status, amount and funds updates. The resource name is the wallet. Evidence is excluded. |

A request records intent. A Stripe confirmation can arrive separately. These events
start with the expanded audit writer and require no historical backfill.

## API

`GET /api/accounts/{accountId}/audit-logs` requires `account.audit.view` on
the requested company. Members without that permission and nonmembers receive
HTTP 403. The response includes `items`, `page`, `pageSize`, `totalItems` and
`totalPages`. All filters are optional and combine with AND.

| Parameter | Meaning |
| --- | --- |
| `actorId`, `resourceId` | Exact user and resource UUIDs |
| `actorType` | Event source, currently `USER` or `STRIPE` |
| `actor`, `search` | Case-insensitive substring of the actor and resource names, respectively |
| `action`, `resourceType` | One action and one resource type from the tables above |
| `from`, `to` | ISO 8601 instants. Start inclusive, end exclusive. |
| `page`, `pageSize` | One-based page, 20 rows by default, maximum 100 per page |
| `sortDirection` | `desc` by default or `asc`, ordered by creation time and then ID |

The dashboard includes both selected dates in the viewer's time zone. For
example, to query the UTC day of 1 June 2026 for role changes, request

```http
GET /api/accounts/{accountId}/audit-logs?action=MEMBER_ROLE_CHANGED&from=2026-06-01T00:00:00Z&to=2026-06-02T00:00:00Z
```

## Rollout and Stripe webhook setup

Deploy the backend with Flyway V23 before the updated dashboard. V23 adds
JSON metadata and a resource index. Earlier entries have empty metadata.
Keep existing subscriptions and **add `issuing_card.updated`** to the cards
destination. Check that the signed connected-account destinations receive
the following events.

| Endpoint | Events used for financial history |
| --- | --- |
| `/api/webhooks/cards` | `issuing_card.updated` |
| `/api/webhooks/accounts` | `account.external_account.created`, `account.external_account.updated`, `account.external_account.deleted` |
| `/api/webhooks/wallets` | `treasury.received_credit.created`, `treasury.received_credit.succeeded`, `treasury.received_credit.failed` |
| `/api/webhooks/wallets` | `treasury.outbound_transfer.created`, `treasury.outbound_transfer.posted`, `treasury.outbound_transfer.failed`, `treasury.outbound_transfer.canceled`, `treasury.outbound_transfer.returned`, `treasury.outbound_transfer.expected_arrival_date_updated` |

The backend needs read access to connected-account issuing cards and outbound
transfers. It checks current Stripe state before applying card updates or a
changed arrival estimate so delayed callbacks cannot restore an older value.
Jexis supports one spending limit per interval. If Stripe sends category-specific
limits or repeats an interval, the existing limits stay in place and the card
status can still synchronize.

## Storage and operations

The writer requires an existing transaction. A failed insert rolls back the
local change in that transaction. Remote Stripe operations can still have
succeeded. Events use selected fields and omit full card and bank numbers,
addresses, setup tokens and raw Stripe payloads.

The PostgreSQL trigger rejects updates, deletes and truncation.
Database owners can change the schema, so deployments with separate runtime
and migration roles should grant the runtime role only SELECT and INSERT on
`audit_logs`.

Historical identifiers and names are retained after membership and user
deletion. There is no automatic expiration. Include this data in backup and
retention planning.

For a smoke test, invite a member to a test company. After they accept, change
their role and remove them. As the owner, check for two invitation events and
three membership events. Check that the removed member
cannot fetch the log and that a second company's history is unchanged.
In Stripe test mode, freeze a test card and replay the update webhook. Verify
that the freeze appears once with the correct actor and a masked card label.
