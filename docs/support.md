# Customer support

## Customer workflow

Open the headset icon on **All accounts** or choose **Personal → Customer support** in a company workspace. The same personal inbox is available at `/app/support` without company membership. The server takes the requester from the signed-in session. Company owners and other members have no access through their company roles.

Choose **New ticket**, select a category, enter a subject and describe the problem. Keep passwords, verification codes and full card numbers out of requests. Open a ticket to read the conversation or reply. A reply to a resolved ticket reopens it.

## Agent workflow

Open **Administration → Ticket inbox** at `/admin/tickets`. The [Support role](admin-members.md) grants ticket access independently of platform administration.

- **Unassigned** shows reference, category, status and timestamps. Search by reference, including the displayed `#` prefix. Agents cannot claim their own requests.
- **Claim ticket** assigns the work to you and opens the conversation with the customer's public ID. If someone else claimed it first, the queue refreshes. The server locks the ticket and checks current ownership on every change.
- **Assigned to me** includes your active and resolved tickets. Search by reference or subject, filter by category and status, or choose **Unread only**.
- **Return to queue** removes your access and makes unresolved work available to others. Removing the Support role or disabling MFA also releases assignments. Resolved tickets stay closed until reopened.

| Action | Resulting status |
| --- | --- |
| Customer submits a request | Open |
| Agent claims a ticket or resumes work | In progress |
| Agent replies or asks to wait | Waiting for customer |
| Customer replies while the agent is waiting | In progress |
| Agent resolves the issue | Resolved |
| Customer replies after resolution or the assigned agent reopens | Reopened |
| Agent returns an unresolved ticket | Open, or reopened if already reopened |

## Notifications

The headset badge counts tickets with unread updates. Customers receive in-app notifications for agent replies and status changes. Agents receive updates for customer replies on their assigned tickets. When no assigned updates are unread, the agent badge shows the number of unassigned requests. Both counts appear in the inbox. Opening a conversation in a visible tab acknowledges only the revision displayed.

Counts refresh every 30 seconds in the foreground and on focus or reconnect. Open conversations refresh every 15 seconds. Ticket text stays out of email, company notifications, URLs and platform audit events.

## API

Apply [Flyway V35](../backend/src/main/resources/db/migration/V35__support_tickets.sql) before enabling the UI. Review existing Support grants before deployment. Ensure all servers support assignment release before agents begin claiming requests.

The customer base path is `/api/support/tickets`. The agent base path is `/api/admin/tickets`. Both accept the following routes.

| Method and suffix | Behavior |
| --- | --- |
| GET base path | One-based page with `items`, `page`, `pageSize`, `total` and `pages`. Agents select `queue=UNASSIGNED` (default) or `queue=MINE`. |
| GET `/alerts` | Returns `unread` and `unassigned` counts. Customer responses always report zero unassigned. |
| GET `/{id}` | Summary, revision and ordered history for the requester or current assignee. Only the assignee receives the requester's public ID. |
| POST `/{id}/replies` | Send `message` up to 4,000 characters. Agents also send the reviewed `revision`. |
| PATCH `/{id}/read` | Send the displayed `revision`. A stale receipt leaves new updates unread. |

Lists accept `page`, `pageSize` (default 20, maximum 100), `category`, `status`, and `unread=true` for personal or assigned tickets. Send URL-encoded search text in `X-Jexis-Search`. Subjects are searchable only on personal or assigned tickets.

Customers create a ticket with POST to the base path. Supply `subject` (up to 160 characters), `message` and one of `ACCOUNT`, `CARDS`, `PAYMENTS`, `BILLING`, `TECHNICAL` or `OTHER` as `category`. A successful request returns HTTP 201 and the ticket UUID in `id`.

Agents claim with POST `/{id}/claim`, return with POST `/{id}/return` and change status with PATCH `/{id}/status`. Return and status changes require `revision`. Supply `status` as `IN_PROGRESS`, `WAITING_FOR_CUSTOMER`, `RESOLVED` or `REOPENED`. Only resolved tickets can transition to reopened. A competing claim, stale write or invalid transition returns HTTP 409. Inaccessible conversations return HTTP 404.
