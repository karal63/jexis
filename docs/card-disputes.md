# Card disputes

Cardholders can report an unauthorized captured card purchase from **My Transactions**. Account owners and admins can also file from account Transactions. In **My Transactions → Authorizations**, cardholders can freeze their card from an approved pending charge. Freezing sets the card to inactive. Charges the merchant already has approval for can still settle. Account owners and admins can reactivate the card with the existing card controls.

Merchant issues go to `hello@jexis.com`. A Jexis platform admin reviews the issue and collects evidence for the appropriate Stripe Issuing reason. For merchant disputes, collect the customer's attempt to resolve the issue with the merchant and any supporting records before filing.

## Submit through the API

Use `POST /api/accounts/{accountId}/transactions/{transactionId}/dispute`. Use Jexis account and transaction IDs. Send the amount in minor units as a string and use the exact reason with its matching evidence object. The reason is `fraudulent` for the self-service form. Platform admins can submit all eight reasons. The request requires `confirmedUnauthorized: true` for fraud.

Example body for a purchase the merchant did not deliver.

```json
{
  "amount": "2500",
  "disputeEvidence": {
    "reason": "not_received",
    "notReceived": {
      "explanation": "The buyer contacted the merchant after the expected delivery date and the merchant confirmed the order was never shipped.",
      "productDescription": "Desk lamp",
      "productType": "merchandise",
      "expectedAt": 1796083200
    }
  }
}
```

Check the reason-specific DTO and use connected-account Stripe file IDs for any supporting documents. `GET .../dispute/quote` returns the outstanding amount Jexis can verify for the purchase. Deduct any refunds that Stripe could not link to the original purchase before submitting. For a partially refunded purchase, file only for the unpaid amount.

The submit endpoint returns `202` while the request is queued. Poll `GET /api/accounts/{accountId}/transactions/{transactionId}/dispute` for the current case or check the transaction details. `UNDER_REVIEW` means Stripe confirmed submission. The original `POST /api/dispute/create` endpoint still creates a draft.

## Webhooks and stalled requests

Apply Flyway migration V19. In Stripe, point connected-account events at `/api/webhooks/disputes` and configure the endpoint signing secret with `STRIPE_DISPUTE_WEBHOOK`. Subscribe to `issuing_dispute.created`, `issuing_dispute.updated`, `issuing_dispute.submitted`, `issuing_dispute.closed`, `issuing_dispute.funds_reinstated`, and `issuing_dispute.funds_rescinded`.

Look up the dispute using the transaction-scoped GET above and the Jexis transaction ID in application logs. Stripe request IDs are logged when provider calls fail. In the connected account's Stripe Dashboard, open the Issuing purchase and check its matching dispute. Jexis adds `jexis_transaction_id` and `jexis_dispute_operation` metadata to drafts it creates.

After 23 hours of uncertain delivery, the worker looks for a Stripe outcome and puts still-uncertain requests in **Review required**. Verify the reason, amount, evidence, and submission state in Stripe before acting on the existing case. Complete a verified, authorized draft in Stripe when appropriate, or resend its latest webhook if Stripe already processed it and the local case is stale. Escalate ambiguous or missing matches to Stripe support with the request ID before creating a new draft.
