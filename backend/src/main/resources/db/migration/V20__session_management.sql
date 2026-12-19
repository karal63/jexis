ALTER TABLE auth_sessions
    ADD COLUMN browser VARCHAR(64),
    ADD COLUMN operating_system VARCHAR(64),
    ADD COLUMN device_type VARCHAR(32),
    ADD COLUMN last_active_at TIMESTAMP WITH TIME ZONE;
