# Account permissions

`GET /accounts/{accountId}/permissions` returns a JSON array of capability names for the authenticated account member. Nonmembers receive 403. Account roles are resolved on the backend, independently of global user roles.

| Permission | OWNER | ADMIN | MEMBER |
| --- | --- | --- | --- |
| `account.settings.manage` | Yes | Yes | No |
| `account.onboarding.manage` | Yes | Yes | No |
| `account.delete` | Yes | No | No |
| `account.wallets.view` | Yes | Yes | No |
| `account.authorizations.view` | Yes | Yes | No |
| [`account.audit.view`](audit-logs.md) | Yes | Yes | No |
| `account.wallets.manage` | Yes | No | No |
| `account.cardholders.manage` | Yes | Yes | No |
| `account.cards.manage` | Yes | Yes | No |

An owner or admin can issue a 24-hour cardholder setup link. The link authorizes the selected member to sign in and create their own cardholder record for that account.

Frontend consumers import `useAccountPermissions`, `PermissionGate`, and `RequireAccountPermission` from `@/features/accounts`. Use `can(permission)` for conditional actions, `PermissionGate` for hidden UI, and a `RequireAccountPermission` parent route for direct URL protection. Every account route belongs under `AccountMembershipBoundary`.

To add a capability, add its typed name to the backend `AccountPermission` enum and frontend `AccountPermission` union, derive its grant from backend authorization, then use the same name for the UI gate and route guard. Endpoint security must continue to enforce authorization independently.

Permissions are cached per account, cleared on logout, and refreshed on account entry and focus. Each entry waits for a fresh response, including cached accounts. Background refresh preserves mounted forms until the result changes access. An account-resource 403 refreshes that account's permissions, including after an authentication retry; it does not globally redirect unrelated API failures.

Denied features redirect with history replacement to the account overview; inaccessible accounts redirect to the account list. Loading and retryable failures do not grant access. Existing onboarding status and bank-setup prerequisites still apply. Legacy onboarding permission fields remain in the API for compatibility, but the UI uses the permissions endpoint.
