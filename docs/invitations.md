# Employee invitations

In **Team → Invite employee**, enter an email and choose a role. Owners can
invite members or admins. Admins can invite members. Only owners can resend or
revoke admin invitations. Ownership cannot be assigned by invitation.

Use **Team → Invitations** to search by email, check the last send and expiry,
resend or revoke a pending invitation, and open an accepted employee's current
membership. An expired, declined or revoked invitation remains in history.
**Invite again** prefills a new invitation.

## Joining a company

The email opens `/invitations/{id}` on the frontend. Sign in or sign up with
the invited address and activate the email. The link opens a review screen.
Membership begins only when the recipient selects **Accept**. A forwarded
link gives no access to another address. To change accounts, sign out on the
review screen.

**All accounts** shows pending invitations independently of company membership.
The company switcher shows a count and links to this list. The frontend polls
every 30 seconds while focused. Existing users can respond without opening email.
New users can return to the invitation tab after activation or use All accounts.

The server checks the current user's activation and matches the trimmed,
lowercased email. It does not strip plus tags or dots. An invitation can precede
signup. Sending does not create a user or reveal whether an address is registered.

## State and limits

- Each company can have one pending invitation per normalized email. Existing
  members cannot be invited. Different companies can invite the same address.
- An invitation lasts seven days. A resend keeps its ID, resets the deadline
  and increments the send count. Wait 60 seconds between sends. See
  [email rate limits](rate-limiting.md) for shared Redis limits.
- A revoke, decline or acceptance closes the invitation immediately. Expiry is
  enforced on reads and actions even before the scheduled expiry audit runs.
- Pending invitations reserve no seats. Acceptance checks the current plan
  under the company lock. If capacity is unavailable the API returns
  `409 INVITATION_CAPACITY`, leaves the invitation pending and alerts management
  once for that invitation. Retry after capacity becomes available.
- Acceptance and membership creation commit together. The company inbox receives
  one membership notification for both audit records. Revocation does not recall
  previously queued email. Its link can no longer be used to join.

## HTTP API

All paths are relative to `/api` and require authentication.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/accounts/{accountId}/invitations` | Send with JSON fields `email` and `role` (`MEMBER` or `ADMIN`) |
| GET | `/accounts/{accountId}/invitations` | Newest first, optional email `search`, one-based `page`, `pageSize` from 1 to 100 |
| POST | `/accounts/{accountId}/invitations/{id}/resend` | Send another email |
| POST | `/accounts/{accountId}/invitations/{id}/revoke` | Revoke |
| GET | `/me/invitations` | List active invitations for the verified email |
| GET | `/me/invitations/{id}` | Review a matching invitation and its current status |
| POST | `/me/invitations/{id}/accept` | Join with the role stored on the invitation |
| POST | `/me/invitations/{id}/decline` | Decline without joining |

## Deployment

Deploy Flyway V26 and the backend together with the updated frontend. Retire
older backend instances that expose `POST /members/add`. Existing memberships
and public IDs are unchanged. Cardholder setup links are independent.

Set `APP_ORIGIN` to the frontend origin, normally `http://localhost:5173` for
Vite. The web server must serve the frontend entry point for direct visits to
`/invitations/{id}`. Keep `PUBLIC_API_URL` pointed at the API for activation
links. Invitation mail uses the existing [transactional outbox](email-delivery.md)
and the sender's selected English or Polish language. A successful send response
means the message was queued. SMTP delivery can occur later.
