-- Keep failure history after a successful retry clears the operational flag.
ALTER TABLE invoices ADD COLUMN first_payment_failure timestamptz, ADD COLUMN paid_at timestamptz;
UPDATE invoices SET first_payment_failure = payment_failed_at WHERE payment_failed_at IS NOT NULL;

CREATE INDEX invoices_first_failure_idx ON invoices (first_payment_failure) WHERE first_payment_failure IS NOT NULL;
CREATE INDEX invoices_paid_idx ON invoices (coalesce(paid_at, created_at AT TIME ZONE 'UTC')) WHERE status = 'PAID';
CREATE INDEX transactions_created_idx ON transactions (created_at);
CREATE INDEX declined_authorizations_created_idx ON authorizations (created_at) WHERE approved = false;
CREATE INDEX disputes_created_idx ON disputes (created_at);
