ALTER TABLE transactions
    DROP CONSTRAINT transactions_status_check,
    ADD CONSTRAINT transactions_status_check
        CHECK (status IN ('COMPLETED', 'FAILED', 'CANCELED', 'PROCESSING', 'RETURNED'));
