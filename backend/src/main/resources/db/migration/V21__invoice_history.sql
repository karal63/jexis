ALTER TABLE invoices
    ADD COLUMN invoice_number varchar(255),
    ADD COLUMN amount_due bigint,
    ADD COLUMN amount_remaining bigint,
    ALTER COLUMN invoice_pdf TYPE text,
    ALTER COLUMN hosted_invoice_url TYPE text;

CREATE INDEX invoices_subscription_history_idx
    ON invoices (subscription_id, created_at DESC, id DESC);
