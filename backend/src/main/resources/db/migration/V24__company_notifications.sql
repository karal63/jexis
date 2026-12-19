CREATE TABLE notifications (
    id uuid PRIMARY KEY,
    account_id uuid NOT NULL REFERENCES accounts(id),
    recipient_id uuid NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    audit_log_id uuid NOT NULL REFERENCES audit_logs(id),
    audience varchar(16) NOT NULL CHECK (audience IN ('PERSONAL', 'MANAGEMENT', 'OWNER')),
    created_at timestamptz NOT NULL,
    read_at timestamptz,
    UNIQUE (recipient_id, audit_log_id)
);

CREATE INDEX notifications_history_idx ON notifications (recipient_id, created_at DESC, id DESC);
CREATE INDEX notifications_unread_idx ON notifications (recipient_id, audience) WHERE read_at IS NULL;
