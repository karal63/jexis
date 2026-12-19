# Wallet funding

Open a wallet and select **Add money** to see its bank transfer instructions.
The owner initiates the USD transfer at the sending bank. Opening the dialog
does not move any money. A linked payout bank is a withdrawal destination.
It is separate from the wallet's receiving account.

## Stripe setup

1. Confirm that the connected account's Treasury financial account is open,
   supports USD, and has an active `financial_addresses.aba` feature.
   Jexis requests this feature when creating a wallet. Check existing wallets
   separately in Stripe. See [financial account features](https://docs.stripe.com/treasury/connect/account-management/financial-account-features).
2. On the connected-account event destination for `/api/webhooks/wallets`,
   keep the outbound transfer events and enable
   `treasury.received_credit.created`, `treasury.received_credit.succeeded`
   and `treasury.received_credit.failed`. Use the API version expected by
   the installed Stripe Java SDK and the endpoint signing secret for the
   corresponding environment in `STRIPE_WALLET_WEBHOOK`.
3. Test in a Stripe sandbox before enabling live transfers. Never send real
   funds to test account details.

## Access and history

Only the account owner can request
`GET /api/accounts/{accountId}/wallets/{walletId}/deposit-details`.
An `ACTIVE` response includes the bank, account holder, routing and account
numbers, supported networks, currency and test mode flag. Jexis shows only
the ACH and US domestic wire options supported by that address. Pending
activation returns `PENDING`. Missing details, inactive features, closed
financial accounts and inbound restrictions return `UNAVAILABLE` without
bank details. An upstream lookup failure returns HTTP 502.

The response uses `Cache-Control: no-store`. Keep response bodies out of
logging and analytics. The dialog keeps the details in memory until closed
and masks the account number by default. Copying places the full value on
the device clipboard.

Owners and account admins can view **Funding**. The tab uses the existing
paginated transactions API with `walletId`, `type=INBOUND_TRANSFER` and
`direction=CREDIT`. The table and balance refresh every 15 seconds while
the wallet page is focused. An externally initiated payment appears once
Stripe reports a [received credit](https://docs.stripe.com/treasury/connect/moving-money/into/received-credits).
The app cannot show transfers that the sending bank has yet to report to Stripe.

## Delivery and recovery

For ACH and domestic wires, a successful credit maps to `COMPLETED` and
a declined credit maps to `FAILED`. Failed records can lack a Treasury
transaction ID. Sender bank and last four digits are optional. The Stripe
credit ID identifies one local transaction across retries. Conflicting
statuses trigger a lookup against the connected account. A wallet lock
serializes bank transfers, and the history update and Stripe cash balance
refresh commit together. The balance comes from Stripe in USD cents.

At minute 15 of each hour the backend checks the latest seven days of
received credits for each active wallet. Each backend instance runs the
check. Use `STRIPE_WALLET_FUNDING_CRON=-` to disable it on extra workers
or override the default with a six-field Spring cron expression. For gaps
older than seven days, review Stripe's delivery logs and resend the
relevant events where available. Investigate reconciliation errors by
credit or financial account ID.

## Sandbox verification

With a test wallet and the owner signed in, open **Add money** and confirm
the test warning. In DEV, send an authenticated request to
`POST /api/test/accounts/{accountId}/wallets/{walletId}/add-money` with
the following body.

```json
{"amount": 1250, "currency": "USD", "network": "ach"}
```

Check for a single $12.50 entry under **Funding** after webhook delivery.
Compare the wallet balance to Stripe's USD cash balance. Resend the event
and verify the entry is still unique. Repeat with `us_domestic_wire`.
Production blocks the simulator. The PostgreSQL test suite also checks
concurrent duplicate delivery and rollback on a failed balance refresh.
