# Jexis global admin development plan

**First release goal** — A trusted operator can find a customer, identify the correct company, explain its current access and review related financial activity without joining the company or changing customer data.

This is a proposed backlog. Paths marked **new** are API proposals. Existing routes are relative to `/api`. The milestones assume one developer and an initial operator who already holds global `ADMIN`. If another person needs access sooner, move the delegation checklist ahead of their first sign-in.

## When to add roles

Define permissions in the first pull request. Introduce a role when a real person needs a different set of permissions. Decide that person's scope before granting access. The first new role depends on which responsibility you delegate first.

| Trigger | Role | Initial access | Keep outside the role |
| --- | --- | --- | --- |
| Building the private console | Existing `ADMIN` | Explicitly mapped platform operations for trusted operators | Automatic access to future capabilities, customer credentials and card secrets |
| Someone takes over customer inquiries | `SUPPORT` | Search customers, see masked company and membership summaries, onboarding state and limit explanations | Detailed financial records, session changes, credentials, billing changes and staff grants |
| Someone handles subscriptions or invoices | `FINANCE` | Billing history, subscription status, invoices and reconciliation read access | Publishing prices, editing limits, initiating transfers and managing staff |
| Someone investigates fraud or disputes | `RISK` | Case records and relevant card, transaction and authorization history | Filing disputes or restricting cards until separately authorized |
| Someone independently reviews access or actions | `AUDITOR` | Scoped, read-only audit events and redacted identifiers | Raw customer profiles, exports by default and all operational changes |
| Someone maintains integrations | `OPERATIONS` | Health, queues, redacted failure details and sync status | Customer content, secrets and unrestricted replay |
| A second administrator needs broad operations access without authority to grant roles | `SUPER_ADMIN` or a dedicated access manager | Staff grants, revocation and access review | Implicit inheritance of every financial action |

Keep `USER` and `MODERATOR` without console permissions. Check existing assignments before changing the meaning of `MODERATOR`. A company `OWNER`, `ADMIN` or `MEMBER` keeps its company permissions independently. A person with both kinds of role must still pass the policy for the requested operation.

### Permission model

- Start with a typed backend `AdminPermission` enum, a fixed role-to-permission map and one authorization service. Mirror permission names in TypeScript. Reuse the [company permission pattern](account-permissions.md) under a separate `admin.*` namespace.
- Give roles explicit grants. For users with multiple enabled roles, combine the grants, then enforce target, field and action restrictions. A read grant never implies exporting, changing state or approving a request.
- Start with `admin.console.access`, `admin.users.read`, `admin.companies.read` and `admin.members.read`. Add permissions as features ship. Examples include `admin.transactions.read`, `admin.disputes.submit`, `admin.billing.read`, `admin.entitlements.write`, `admin.audit.read` and `admin.staff.manage`.
- Check every server request and deny missing grants. Keep the existing customer authorization branch on shared routes. Apply masking in the backend response, including nested objects and search results. See [OWASP authorization guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html).
- Require an activated user and MFA-verified session for staff access. Provide enrollment through normal settings. A recovery session can replace the factor before returning to admin through a fresh login. Extend [Jexis step-up verification](two-factor.md) for sensitive changes. See [OWASP MFA guidance](https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html).

### Before granting the first additional role

- [ ] Write three allowed tasks and three forbidden tasks for the person. Verify that the proposed read responses reveal only the fields needed for those tasks.
- [ ] Add a forward Flyway migration for the [PostgreSQL role constraint](../backend/src/main/resources/db/migration/V1__initial_schema.sql#L246) and update [UserRole](../backend/src/main/java/com/jexis/jexis_backend/user/domain/enums/UserRole.java). Deploy readers that understand the new value everywhere before storing it. Test migration from the current schema. Remove new assignments before rolling back to code that cannot read them.
- [ ] Separate staff grants from ordinary user creation. The existing `POST /admin/users/create` accepts roles. Protect that path as well as future assignment endpoints. Require fresh verification, a reason, an audit entry and protection against self-elevation and removal of the last access manager.
- [ ] Review existing global admins before splitting staff management out of `ADMIN`. Bootstrap a verified access manager first. Rehearse recovery in a test environment.
- [ ] Revoke affected staff sessions when grants change. Confirm the next request fails with the old session and cached records disappear. [AuthSessionService](../backend/src/main/java/com/jexis/jexis_backend/auth/application/security/AuthSessionService.java) already reads current roles from the database during authentication.
- [ ] Test direct API calls, deep links, search, nested fields, downloads and mixed company/staff roles. Give the person only the intended role. Review the grants after their first real cases.

Keep role definitions in code initially. Build a role editor only when repeated access changes require combinations the fixed roles cannot reasonably express.

## Milestone 1 — First working admin page

Deliver these changes as small, reviewable pull requests. The first page is the users directory.

| PR | Implementation | Acceptance test |
| --- | --- | --- |
| 1. Policy inventory | Map each admin-only endpoint and each global override on shared routes to a permission. Include user edit, delete and password change, member resources, card reads and disputes. Record current customer access in regression tests. | A company owner, company admin, ordinary user and global moderator all fail global reads. Existing company operations still work. |
| 2. Access enforcement | Implement the permission map and **new** `GET /admin/permissions`. Enforce MFA for the global branch, including old sessions, and distinguish setup required from forbidden access. Apply the server policy to existing global entry points before exposing the console. | An enrolled operator can enter after MFA. A password-only session, revoked operator and recovery session cannot obtain staff data. Enrollment remains reachable. |
| 3. Staff audit | Add a separate append-only platform event store with actor, action, target, optional company, time, outcome, reason and request ID. Record sensitive reads, grants and changes. Exclude credentials, proof headers, raw search terms, evidence and full payment details. | A lookup and a denied privileged operation have traceable outcomes. A rolled-back edit never appears as a successful change. |
| 4. React shell | Add `/admin` under the session guard in [Router.tsx](../frontend/src/app/Router.tsx), outside the company membership boundary. Add an admin layout, permission hook, route guard, environment label and return-to-app link. Use existing RTK Query and English/Polish translations. | Direct navigation works without a selected company. A failed permission fetch shows retry without rendering data. On access loss clear privileged caches. Handle step-up prompts separately. |
| 5. User lookup | Use `GET /admin/users` and `GET /admin/users/{id}`. Add search, activation/role filters, server sorting, page controls, detail links, loading, empty and error states. Keep sensitive queries out of shared URLs. | Find a user by email, distinguish duplicate names, open details and return to the same result page. Test logout and account switching in one browser. |

**Release check** — Deploy to a test environment first. Run the existing customer flows alongside the admin tests. Keep the console private while the authorization inventory or staff audit coverage is incomplete.

## Milestone 2 — Company investigation

- [ ] Build `/admin/companies` from `GET /admin/accounts`. Add **new** `GET /admin/accounts/{id}` for direct links. Show owner, company identifier, creation state, Stripe Connect reference and onboarding status.
- [ ] Add **new** exact `accountId` and `userId` filters to `GET /admin/members`. Link user → memberships → company → team. Distinguish membership IDs from user IDs. Include pending or blocked invitations in a separate read view.
- [ ] Add **new** `GET /admin/accounts/{id}/limits` using the existing limit checker. Return usage, effective value, plan or override source, and denial reason. Show cards, wallets, members and cardholders separately.
- [ ] Add subscription, invoice and recent activity tabs as their APIs become available. Add a dedicated permission for company history. The [existing audit route](audit-logs.md) requires company authorization.
- [ ] Add **new** `GET /admin/search` for permitted object types and exact Jexis or Stripe IDs. Return small masked summaries. Do not fetch every directory into the browser.

**Done when** — An operator can explain why a member cannot join a company, distinguish an exhausted limit from a missing subscription, and see no records from an unrelated company in the selected company's tabs. See [resource limit behavior](account-resource-limits.md).

## Milestone 3 — Financial investigation and review queues

- [ ] Connect existing `/admin/wallets`, `/admin/external-accounts`, `/admin/card-holders`, `/admin/cards`, `/admin/transactions`, `/admin/authorizations` and `/admin/disputes`. Add exact company filters and missing detail endpoints where needed.
- [ ] Link authorization → capture → refund or reversal → dispute. Show merchant and wallet amounts with their currencies, timestamps, status, decline reason when available and masked identifiers.
- [ ] Normalize pagination at the API boundary. Authorizations and subscriptions currently default to page 0, while most other lists default to page 1. Test first and last pages for each endpoint.
- [ ] Build **Action required** from server-side queries for unresolved withdrawals, disputes requiring review, pending card replacements and failed billing. Show age, owner, related records and next step. Add assignment and resolution history before multiple operators share the queue.
- [ ] For an uncertain [outbound transfer](outbound-transfer-retries.md), show the saved command, matching Stripe reference and event history. After the 23-hour cutoff, direct operators to reconciliation. Never offer a fresh submission as a retry.

**Done when** — Trace a declined card payment, a partially refunded purchase and a returned withdrawal from company to source record. A simulated timeout produces one investigation item and no duplicate financial operation.

**Private read-only release** — Milestones 1–3 are sufficient for the initial investigation console. The delegation checklist applies before any narrower role receives access, even if this happens during milestone 1.

## Milestone 4 — Administrative actions

**Priority: High**

- [x] Revoke all sessions for a customer.
- [x] Suspend and reactivate customer access independently of email activation.
- [x] Freeze a card in an emergency and report the provider outcome.
- [x] Confirm the target, impact and reason with fresh verification for each action.
- [x] Show administrative action history with actor, target, time, reason and outcome.

### Implementation plan

1. Add explicit permissions, verified commands and audit history. Enforce suspension at sign-in, session validation and refresh.
2. Connect emergency freezing to the existing card update and synchronization path.
3. Add actions, confirmation and history to the admin console in English and Polish.
4. Verify denied requests, stale state, session invalidation, provider failures and the migration.

See the [operator guide](admin-workspace.md#administrative-actions) for V30 rollout, permissions and recovery steps.

Defer internal notes, activation resends, company restrictions, dispute operations, transfer reconciliation and general approval workflows.

## Milestone 5 — Customer and resource management

**Priority: High**

- [ ] **Edit customer profiles.** Correct first and last names or replace a phone number. Save only the fields the operator changes.
- [ ] **Refresh company details.** Sync the selected company’s name, address and contact information from its linked Stripe account.
- [ ] **Revoke pending invitations.** Verify the company and recipient, then confirm the invitation is still pending.
- [ ] **Correct member roles.** Switch between company `MEMBER` and `ADMIN`. Protect the owner and prevent operators from changing their own role.

Use the existing user and company pages. Apply [Milestone 4 controls](admin-workspace.md#administrative-actions) to each action with a separate permission, a reason, fresh verification and an entry in the affected record’s history.

**Done when** — Verify all four actions in English and Polish. Test that stale or unauthorized changes are rejected and that a membership change affects only the selected company.

## Milestone 6 — Billing and product configuration

This work can follow milestone 2 directly if billing support is the first business need.

- [ ] Start with `/admin/subscriptions` and `/admin/invoices`. Add company, status and date filters. Distinguish local free subscriptions from Stripe subscriptions and show cancellation dates and scheduled changes.
- [ ] Add plan, price and entitlement editors using `/admin/plans` and `/admin/entitlements`. Preview affected companies before publication. Preserve [free-plan protections](free-subscriptions.md).
- [ ] Add subscription overrides. Show inherited, overridden and resulting values together. The current assignment endpoints replace the full list. Preserve unchanged entries and detect conflicting edits before saving.
- [ ] Add tests for expired or ambiguous subscriptions, over-limit downgrades, omitted entitlements, protected free-plan mutations and partial provider failures.

**Done when** — An operator can explain a billing problem, preview a single-company limit change and verify that other companies and unrelated entitlements remain unchanged.

## Milestone 7 — Reporting and operations

- [ ] Build dashboard cards from permission-filtered server aggregates. Start with unresolved cases, overdue invoices, active companies and payment volume. Define date boundaries, currency handling and refund treatment before adding revenue metrics.
- [ ] Add staff audit search, access reviews and scoped exports with redaction, expiry and download logging.
- [ ] Add webhook status, queue age, failed email delivery and integration health. Introduce replay only for supported operations with duplicate protection and outcome tracking.
- [ ] Add tickets, assignments, notifications and escalation rules when several people share customer work. Add settings and feature flags only for changes operators routinely need.

**Done when** — Every dashboard count opens a matching filtered list, operators can investigate a failed synchronization without seeing secrets, and every staff role passes its access tests.

## Verification for each release

- Backend — Run `./backend/gradlew -p backend test`. For schema changes, also run the [PostgreSQL migration tests](../README.md#verification) against a disposable database.
- Frontend — In `frontend/`, run `npm test`, `npm run build`, `npm run lint` and `npm run format:check`. Check English and Polish, keyboard navigation, empty states and denied routes.
- End to end — Use two companies, one user belonging to both, a third unrelated company, a company-only admin, a global admin and each delegated role. Verify direct URLs, filters, nested records, stale tabs and session revocation.
- Rollout — Use test data and Stripe test mode first. Enable reads before writes. Keep a server-side switch for new privileged operations so a rollout can be paused without interrupting the customer workspace.
