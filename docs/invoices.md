# Subscription invoices

Account owners can open **Subscription → Invoices** at
`/app/accounts/:accountId/subscription/invoices`. History includes all of the
account's subscriptions, including canceled ones. A free plan or no current plan
does not hide past invoices. The UI offers payment retry only for the open invoice
identified by the current billing subscription's `payableInvoiceId`.

## API

`GET /api/accounts/{accountId}/invoices` requires account ownership. The optional
query parameters are `status` (`OPEN` or `PAID`), `from` and `to` (inclusive
calendar dates in YYYY-MM-DD format), `page` (default 1) and `pageSize`
(default 20, range 1–100). Results are ordered by creation time and then ID,
both descending. An invalid range or page returns HTTP 400.

Invoice lists return `items`, `page`, `pageSize`, `totalItems` and `totalPages`.
The subscription and global administrator lists also use one-based request and
response pages and flat invoice summaries. Clients should read `subscriptionId`
instead of traversing a nested subscription. The admin response retains `total`
and `pages` aliases.

Customer summaries include the local invoice and subscription IDs, invoice number,
creation time, currency, status, amounts due, paid and remaining, and any Stripe
hosted invoice and PDF URLs. Amounts use the currency's minor units. New invoices
use Stripe's creation time in UTC. V21 preserves the stored timestamp and payment
data of older invoices. Their invoice number, amount due and remaining balance
are unknown until Stripe supplies them on a subsequent sync. The migration does
not contact Stripe.

## Administrator access

The [billing console](admin-workspace.md#billing-and-product-management) uses a separate directory with company, subscription and failure information. Both admin invoice lists omit hosted links and PDFs. Only the dedicated retry permission allows an operator to request a payment attempt with fresh verification. The invoice stays open locally until webhook confirmation.

## Stripe delivery

Configure the invoice webhook destination at `/api/webhooks/invoices` for
`invoice.finalized`, `invoice.payment_failed` and `invoice.paid` with the signing
secret in `STRIPE_INVOICE_WEBHOOK`. The finalized event allows an open invoice to
appear before a payment attempt. An older open event cannot reopen a paid invoice.

A successful `POST /api/invoices/pay/{invoiceId}` starts a payment retry.
The UI refreshes billing status for up to 30 seconds while waiting for webhook
confirmation and provides a manual refresh. A stale retry for an already paid
invoice returns HTTP 409 with code `INVOICE_NOT_OPEN`.
