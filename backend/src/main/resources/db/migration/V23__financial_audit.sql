ALTER TABLE audit_logs ADD COLUMN metadata jsonb NOT NULL DEFAULT '{}';
CREATE INDEX audit_logs_resource_history_idx ON audit_logs (account_id, resource_type, resource_id, created_at DESC);
