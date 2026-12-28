-- Both chart windows read only subscription changes following their first cutoff.
CREATE INDEX audit_subscription_changes_time_idx ON audit_logs (created_at, resource_id)
    WHERE resource_type = 'SUBSCRIPTION' AND action = 'SUBSCRIPTION_CHANGED';
