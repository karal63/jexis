# Company notifications

[Customer support](support.md) uses the headset icon and a separate private inbox.

Open the bell in the company header to see the five latest notifications. Select
**View all notifications** or **Personal → Notifications** for the full history.
Search by person or resource, filter by read status, action, resource and dates,
or sort by time. Both selected dates are included in the viewer’s local time zone.
Opening an item marks it read. **Mark all as read** applies to the whole inbox
even when filters are active. The badge refreshes every 30 seconds while focused,
on returning to the tab and after read actions.

Deploy Flyway V24 with the backend before enabling the dashboard. Delivery starts
with new audit events. It does not import historical activity or require a worker.

The audit event and each recipient's inbox entry commit with the local change.
Delivery failures roll back that transaction. A remote Stripe operation may
already have completed. Read state is independent for each membership. Removing
a member deletes their inbox while preserving the original audit history.

| Event | Recipients |
| --- | --- |
| Employee invitations | Owners and admins. Acceptance is delivered via the membership event. Recipients use [All accounts](invitations.md). |
| Membership, cardholder and card | Owners, admins and the affected member if still present |
| Subscription changes and requests | Owners |
| Other company activity, including transfers and disputes | Owners and admins |

The user performing an action is excluded. Stripe changes have no user actor.
Deleted companies have no accessible inbox. Permissions are checked when listing,
counting and marking notifications. After demotion a member sees only personal
events, with identifiers and management metadata removed. A new membership starts
with a new inbox.

## API

All endpoints are relative to `/api/accounts/{accountId}/notifications`.
The server resolves the recipient from the authenticated user and company.

| Method | Path | Result |
| --- | --- | --- |
| GET | base path | One-based page with items, page, pageSize, totalItems and totalPages. Each item contains id, readAt and event. |
| GET | `/unread-count` | Object with a numeric count |
| PATCH | `/{id}/read` | 204, preserving the original read time. Inaccessible or unknown IDs return 404. |
| PATCH | `/read-all` | 204, applies to the whole visible inbox including other pages |

Use `unread=true` or `unread=false`, `action`, `resourceType`, `search`
(actor or resource name), `from` (inclusive) and `to` (exclusive) to narrow
results. Dates are ISO instants. Results sort by creation time and ID. Supply
`sortDirection=asc` for oldest first. Default page size is 20 and maximum is 100.
See [audit logs](audit-logs.md) for action names and monetary units.
