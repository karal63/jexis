# Admin members and delegated access

Phases 1–3 add staff roles, a roster and access controls. Phase 4 adds a [private ticket inbox](support.md) for Support agents.

## Priority roles

| Role | Included access | Restrictions |
| --- | --- | --- |
| Access manager · `ACCESS_MANAGER` | Find a user by exact public ID, view staff and permissions, change another person's roles and review grants | No customer directory, payment operations or self-management |
| Platform administrator · `ADMIN` | Existing customer, financial, billing, dashboard and operations tools | Requires Access Manager separately to manage staff |
| Support agent · `SUPPORT` | Unassigned summaries and personally assigned conversations | No customer lookup, financial records or account changes |
| Billing specialist · `FINANCE` | Read subscriptions and invoices | No payment retries, plan updates, entitlement changes or transfers |
| Risk analyst · `RISK` | Investigate masked cards, transactions, authorizations and disputes | No wallet balances, card freezing, dispute submission or customer overrides on shared routes |
| Operations engineer · `OPERATIONS` | Review job status, queues and redacted integration failures | No customer content, replay or secrets |
| Auditor · `AUDITOR` | Review completed staff role changes by identifier | No roster, profiles, other platform audit data, exports or writes |

Each role includes `admin.console.access`. [AdminAuthorization](../backend/src/main/java/com/jexis/jexis_backend/admin/AdminAuthorization.java) combines explicit grants. For example, assign both `ADMIN` and `ACCESS_MANAGER` to an operator who needs both sets of tools. Company memberships stay independent. Global `USER` and `MODERATOR` have no console privileges.

## First access manager

1. Review the current global admins. Identify an activated, unsuspended `ADMIN` with a working authenticator and verify their public ID. Prepare a second trusted person for backup access.
2. Apply [Flyway V34](../backend/src/main/resources/db/migration/V34__admin_staff.sql) and deploy compatible readers to every replica. Drain old servers before writing any new role. Existing admins keep operational access. Nobody automatically receives Access Manager.
3. In a reviewed maintenance session, run the [one-time setup script](sql/bootstrap-access-manager.sql) against the intended database with the selected public ID. It refuses to run if a manager or any staff change already exists. The script retains `ADMIN`, adds `ACCESS_MANAGER`, revokes existing sessions and records a system grant with the zero UUID.

   ```sh
   psql -X -v public_id='reviewed-public-id' -f docs/sql/bootstrap-access-manager.sql
   ```

4. Have the first manager sign in with their authenticator and confirm **Administration → Staff** is available. Assign a second manager and verify their sign-in. Test role removal and the access history in staging. Keep role-compatible readers deployed while the database contains new role values.

An access manager can replace their authenticator through settings. Disabling it requires another manager to remove the Access Manager role first. Staff must have all staff roles removed before account deletion. If a manager loses a device, use the [recovery procedure](two-factor.md) or the backup manager. The setup script cannot be reused for routine access changes.

## Manage access

- Open **Staff** at `/admin/staff`. Filter by role or search by name or public ID. The roster shows masked email, sign-in eligibility and MFA status. **Roles and permissions** displays the live server grant map.
- Choose **Add staff member** and enter an existing user's exact public ID. Confirm their identity before selecting roles. New grants require an activated account that is neither suspended nor deleted. The person must enroll and sign in with an authenticator before entering the console.
- Open a staff member, select roles and review their combined permissions. Choose a reason, then confirm with your password and authenticator. Another manager must make changes to your own roles. A stale revision requires a fresh review.
- **Revoke staff access** removes all staff roles. Non-staff roles and company memberships remain intact. A user with no remaining role receives `USER`.
- **Access history** shows who changed access, the target, previous and new roles, reason and time. Selecting an ID as an access manager opens the current or former staff member. Auditors see identifiers only.

## API and enforcement

Paths are relative to `/api`. Search terms travel in the URL-encoded `X-Jexis-Search` header. The roster derives from `user_roles`. A staff change stores an append-only revision in `admin_staff_changes` within the same transaction as the role change and session revocation.

| Endpoint | Permission | Behavior |
| --- | --- | --- |
| `GET /admin/staff` | `admin.staff.read` | One-based pagination, search and optional role filter |
| `GET /admin/staff/roles` | `admin.staff.read` | Fixed role-to-permission matrix |
| `GET /admin/staff/candidate` | `admin.staff.manage` | Exact public ID lookup |
| `GET /admin/staff/{userId}` | `admin.staff.read` | Current or former staff, effective grants and revision |
| `GET /admin/staff/history` | `admin.staff.history.read` | Paginated changes with optional `userId` filter |
| `PUT /admin/staff/{userId}/roles` | `admin.staff.manage` | Supply `revision`, the complete desired staff `roles` array and a `reason` code. Empty roles revoke access. |
| `GET /admin/access-events` | `admin.console.access` | Server-sent revocation signal for the current operator only |

- The write locks both users in stable order and checks that a different active, verified manager still authorizes the operation. This protects the last manager even when two managers try to remove one another. The proof covers target, roles, revision and reason.
- Successful change IDs match the platform audit request ID. The separate [platform audit](admin-workspace.md#api-and-audit) also records challenges, denials and failures. Customer action history omits staff changes.
- Session and refresh credentials stop working at commit. A server-sent event clears open admin tabs on the same replica. Other replicas and browsers without streaming rely on the next request, focus, reconnect or the 60-second foreground permission check. Clients discard mounted records when grants change.
- Run the [verification suites](../README.md#verification) before rollout. Test direct URLs, mixed roles, concurrent saves, MFA and revocation in both languages.

## Phase 4 — Support tickets

Apply [Flyway V35](../backend/src/main/resources/db/migration/V35__support_tickets.sql) and review existing Support grants before rollout. The role now grants access to the [ticket inbox](support.md). An agent needs an activated account and a verified authenticator session.

- [x] Customers submit private requests under their own identity. Tickets have no company association.
- [x] Unassigned summaries show reference, category, status and timestamps. Subject, message text and requester identity stay private until claim.
- [x] Queue access, claiming, reading assigned conversations, replying and status changes have separate permissions. Scope applies before search, counts and pagination.
- [x] Competing claims, returns, reopenings and notifications are handled transactionally. Removing Support or disabling MFA releases assignments.
- [x] Integration tests race two agents and check that former assignees cannot read or reply using stale tabs.
