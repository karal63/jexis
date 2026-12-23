CREATE TABLE admin_audit_events (
    id uuid PRIMARY KEY,
    request_id uuid NOT NULL UNIQUE,
    actor_id uuid NOT NULL,
    action varchar(80) NOT NULL,
    operation varchar(160) NOT NULL,
    target_id uuid,
    account_id uuid,
    outcome varchar(32) NOT NULL,
    reason varchar(80) NOT NULL,
    created_at timestamptz NOT NULL
);
CREATE INDEX admin_audit_actor_history ON admin_audit_events (actor_id, created_at DESC);
CREATE INDEX admin_audit_target_history ON admin_audit_events (target_id, created_at DESC);

CREATE TRIGGER admin_audit_append_only
    BEFORE UPDATE OR DELETE OR TRUNCATE ON admin_audit_events
    FOR EACH STATEMENT EXECUTE FUNCTION reject_audit_log_mutation();
