ALTER TABLE invoices ADD COLUMN payment_failed_at timestamptz;
CREATE INDEX transactions_authorization_history ON transactions (authorization_id)
    WHERE authorization_id IS NOT NULL;
CREATE INDEX transfer_command_reference ON outbound_transfer_commands (wallet_id, stripe_transfer_id);
CREATE INDEX transactions_wallet_history ON transactions (wallet_id, created_at DESC, id);
CREATE INDEX authorizations_wallet_history ON authorizations (wallet_id, created_at DESC, id);

-- Only an exact provider reference on the same wallet can join a command to a movement.
-- Commands with no reply and movements predating the command log must both remain visible.
CREATE VIEW admin_transfers AS
SELECT coalesce(c.id, t.id) id, w.account_id, w.id wallet_id, w.name wallet_name,
       c.id command_id, c.external_account_id, t.id transaction_id,
       coalesce(c.stripe_transfer_id, t.stripe_object_id) stripe_transfer_id,
       t.stripe_transaction_id, c.stripe_account_id, c.financial_account_id, c.destination_id,
       coalesce(t.bank_name, b.bank_name) bank_name,
       CASE WHEN coalesce(t.bank_account_last4, b.last4) ~ '^[0-9]{4}$'
            THEN coalesce(t.bank_account_last4, b.last4) END last4,
       coalesce(t.type, 'OUTBOUND_TRANSFER') type,
       c.amount requested_amount, c.currency requested_currency,
       coalesce(t.amount, c.amount) amount, coalesce(t.currency, c.currency) currency,
       coalesce(c.created_at, t.created_at AT TIME ZONE 'UTC') created_at,
       c.created_at + interval '23 hours' cutoff_at,
       t.expected_arrival_date AT TIME ZONE 'UTC' expected_arrival_date,
       CASE WHEN t.id IS NOT NULL THEN t.status
            WHEN c.stripe_transfer_id IS NOT NULL THEN 'AWAITING_EVENT'
            WHEN EXISTS (SELECT 1 FROM audit_logs l WHERE l.account_id = w.account_id
                AND l.resource_type = 'TRANSFER' AND l.resource_id = c.id AND l.action = 'TRANSFER_REJECTED')
                THEN 'REJECTED'
            ELSE 'UNCONFIRMED' END status,
       CASE WHEN t.id IS NOT NULL AND c.id IS NOT NULL
            THEN abs(t.amount::numeric) <> c.amount OR lower(t.currency) <> lower(c.currency)
            ELSE false END mismatch
FROM outbound_transfer_commands c
FULL JOIN (SELECT * FROM transactions WHERE type IN ('INBOUND_TRANSFER','OUTBOUND_TRANSFER')) t
    ON t.wallet_id = c.wallet_id AND t.stripe_object_id = c.stripe_transfer_id AND t.type = 'OUTBOUND_TRANSFER'
JOIN wallets w ON w.id = coalesce(c.wallet_id, t.wallet_id)
LEFT JOIN external_accounts b ON b.id = c.external_account_id AND b.account_id = w.account_id;

-- One row per unresolved source. The company owner is a contact, not a staff assignment.
CREATE VIEW admin_financial_reviews AS
SELECT r.*, a.owner_id, r.issue IN ('RECONCILE_TRANSFER','AMOUNT_MISMATCH','RECONCILE_DISPUTE') reconcile
FROM (
    SELECT id, account_id, created_at, 'transfers' AS source,
           CASE WHEN mismatch THEN 'AMOUNT_MISMATCH'
                WHEN cutoff_at <= now() THEN 'RECONCILE_TRANSFER'
                ELSE 'CHECK_TRANSFER' END AS issue, status, amount, currency
    FROM admin_transfers WHERE status IN ('UNCONFIRMED','AWAITING_EVENT') OR mismatch
    UNION ALL
    SELECT coalesce(d.id,t.id), w.account_id, coalesce(s.first_attempt_at, d.created_at AT TIME ZONE 'UTC'),
           CASE WHEN d.id IS NULL THEN 'transactions' ELSE 'disputes' END,
           CASE WHEN s.error_code = 'DISPUTE_REVIEW_REQUIRED' THEN 'RECONCILE_DISPUTE' ELSE 'CHECK_DISPUTE' END,
           coalesce(s.error_code, d.status), coalesce(d.amount,s.amount), coalesce(d.currency,t.currency)
    FROM disputes d FULL JOIN dispute_submissions s ON s.transaction_id = d.transaction_id
    JOIN transactions t ON t.id = coalesce(d.transaction_id,s.transaction_id)
    JOIN wallets w ON w.id = t.wallet_id
    WHERE d.status IN ('NEEDS_RESPONSE','WARNING_NEEDS_RESPONSE')
       OR (s.error_code IS NOT NULL AND (d.id IS NULL OR d.status = 'UNDER_REVIEW' AND s.error_code = 'DISPUTE_REVIEW_REQUIRED'))
    UNION ALL
    SELECT c.id, w.account_id, coalesce((SELECT max(created_at) FROM audit_logs l
              WHERE l.account_id = w.account_id AND l.resource_type = 'CARD' AND l.resource_id = c.id
                AND l.action = 'CARD_REPLACEMENT_STARTED'), coalesce(c.updated_at,c.created_at) AT TIME ZONE 'UTC'),
           'cards', 'CHECK_REPLACEMENT', c.replacement_reason, null, null
    FROM cards c JOIN wallets w ON w.id = c.stripe_financial_account_id WHERE c.replacement_pending
    UNION ALL
    SELECT i.id, s.account_id, coalesce(i.payment_failed_at, i.created_at AT TIME ZONE 'UTC'),
           'invoices', 'CHECK_BILLING', s.status, i.amount_remaining, i.currency
    FROM invoices i JOIN subscriptions s ON s.id = i.subscription_id
    WHERE i.status = 'OPEN' AND (i.payment_failed_at IS NOT NULL OR s.status IN ('PAST_DUE','UNPAID'))
) r JOIN accounts a ON a.id = r.account_id;

-- Source rows show their current status at the original event time. Audit entries are
-- historical transitions. Dispute audit events use the purchase ID, including before filing.
CREATE VIEW admin_financial_activity AS
SELECT a.id, w.account_id, a.wallet_id, a.card_id, a.id authorization_id, null::uuid transaction_id,
       null::uuid command_id, 'authorizations' AS source, a.id record_id, 'CARD_AUTHORIZATION' AS event,
       coalesce(a.stripe_created_at,a.created_at) AT TIME ZONE 'UTC' created_at,
       a.status, a.approved, a.decline_reason, a.amount, a.currency, a.merchant_name
FROM authorizations a JOIN wallets w ON w.id = a.wallet_id
UNION ALL
SELECT t.id, w.account_id, t.wallet_id, t.card_id, t.authorization_id, t.id, c.id,
       'transactions', t.id, t.type, coalesce(t.stripe_created_at,t.created_at) AT TIME ZONE 'UTC',
       t.status, null, null, t.amount, t.currency, t.merchant_name
FROM transactions t JOIN wallets w ON w.id = t.wallet_id
LEFT JOIN outbound_transfer_commands c ON t.type = 'OUTBOUND_TRANSFER'
    AND c.wallet_id = t.wallet_id AND c.stripe_transfer_id = t.stripe_object_id
UNION ALL
SELECT d.id, w.account_id, t.wallet_id, t.card_id, t.authorization_id, t.id, null,
       'disputes', d.id, 'DISPUTE', d.created_at AT TIME ZONE 'UTC', d.status,
       null, null, d.amount, d.currency, t.merchant_name
FROM disputes d JOIN transactions t ON t.id = d.transaction_id JOIN wallets w ON w.id = t.wallet_id
UNION ALL
SELECT l.id, l.account_id,
       coalesce(t.wallet_id,c.wallet_id,card.stripe_financial_account_id,
                CASE WHEN l.resource_type = 'WALLET' THEN l.resource_id END),
       coalesce(t.card_id,card.id), t.authorization_id, t.id, c.id,
       CASE l.resource_type WHEN 'TRANSFER' THEN 'transfers' WHEN 'DISPUTE' THEN 'transactions'
            WHEN 'CARD' THEN 'cards' WHEN 'CARDHOLDER' THEN 'card-holders'
            WHEN 'WALLET' THEN 'wallets' WHEN 'BANK_ACCOUNT' THEN 'external-accounts' END,
       coalesce(c.id,l.resource_id), l.action, l.created_at,
       CASE WHEN l.resource_type = 'DISPUTE' THEN l.changes->'status'->>'after' END,
       null, null, null, null, null
FROM audit_logs l
LEFT JOIN transactions t ON l.resource_type IN ('TRANSFER','DISPUTE') AND l.resource_id = t.id
LEFT JOIN outbound_transfer_commands c ON l.resource_type = 'TRANSFER'
    AND (c.id = l.resource_id OR (c.wallet_id = t.wallet_id AND c.stripe_transfer_id = t.stripe_object_id))
LEFT JOIN cards card ON l.resource_type = 'CARD' AND l.resource_id = card.id
WHERE l.resource_type IN ('WALLET','CARDHOLDER','CARD','BANK_ACCOUNT','TRANSFER','DISPUTE')
    AND l.action <> 'CARDHOLDER_INVITED';
