CREATE TABLE audit_logs (
    id uuid PRIMARY KEY,
    account_id uuid NOT NULL REFERENCES accounts(id),
    actor_id uuid,
    actor_name varchar(512) NOT NULL,
    actor_type varchar(32) NOT NULL,
    action varchar(80) NOT NULL,
    resource_type varchar(48) NOT NULL,
    resource_id uuid NOT NULL,
    resource_name varchar(512) NOT NULL,
    changes jsonb NOT NULL,
    created_at timestamptz NOT NULL,
    CHECK (actor_type <> 'USER' OR actor_id IS NOT NULL)
);

CREATE INDEX audit_logs_account_history_idx ON audit_logs (account_id, created_at DESC, id DESC);

-- The application currently runs Flyway as the same database role that writes events.
-- Reject mutations even when that role owns the table.
CREATE FUNCTION reject_audit_log_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Audit logs are append-only';
END;
$$;

CREATE TRIGGER audit_logs_append_only
    BEFORE UPDATE OR DELETE OR TRUNCATE ON audit_logs
    FOR EACH STATEMENT EXECUTE FUNCTION reject_audit_log_mutation();
