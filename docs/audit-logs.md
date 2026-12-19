# Company audit logs

Owners and admins can open **Management → Audit logs** in the company workspace.
Select an action to see the timestamp, actor, affected member, identifiers and
before and after values. The name filters match the names recorded at the time,
so they work after a member leaves. Use the identifiers in the drawer to
distinguish people with the same name.

## Coverage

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

Only committed membership changes appear. Failed attempts, unchanged values,
profile edits outside the company, and financial activity are outside this scope.

## API

`GET /api/accounts/{accountId}/audit-logs` requires `account.audit.view` on
the requested company. Members without that permission and nonmembers receive
HTTP 403. The response includes `items`, `page`, `pageSize`, `totalItems` and
`totalPages`. All filters are optional and combine with AND.

| Parameter | Meaning |
| --- | --- |
| `actorId`, `resourceId` | Exact user and membership UUIDs |
| `actor`, `search` | Case-insensitive substring of the actor and affected member names, respectively |
| `action`, `resourceType` | Action from the table above and resource type `MEMBER` |
| `from`, `to` | ISO 8601 instants. Start inclusive, end exclusive. |
| `page`, `pageSize` | One-based page, 20 rows by default, maximum 100 per page |
| `sortDirection` | `desc` by default or `asc`, ordered by creation time and then ID |

The dashboard includes both selected dates in the viewer's time zone. For
example, to query the UTC day of 1 June 2026 for role changes, request

```http
GET /api/accounts/{accountId}/audit-logs?action=MEMBER_ROLE_CHANGED&from=2026-06-01T00:00:00Z&to=2026-06-02T00:00:00Z
```

## Storage and operations

The writer requires an existing transaction. A failed insert rolls back the
membership change. Only role and display-name fields are allowed in the change
payload. The PostgreSQL trigger rejects updates, deletes and truncation.
Database owners can change the schema, so deployments with separate runtime
and migration roles should grant the runtime role only SELECT and INSERT on
`audit_logs`.

Historical identifiers and names are retained after membership and user
deletion. There is no automatic expiration. Include this data in backup and
retention planning.

For a smoke test, add a member in a test company, change their role, then remove
them. Verify the three events as the owner. Check that the removed member
cannot fetch the log and that a second company's history is unchanged.
