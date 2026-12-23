CREATE TABLE user_two_factor (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    encrypted_secret BYTEA NOT NULL,
    enabled_at TIMESTAMPTZ NOT NULL,
    last_used_time_step BIGINT NOT NULL
);

CREATE TABLE two_factor_recovery_codes (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    code_hash VARCHAR(64) NOT NULL UNIQUE,
    used_at TIMESTAMPTZ
);
CREATE INDEX recovery_codes_user_idx ON two_factor_recovery_codes(user_id);

CREATE TABLE two_factor_challenges (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    session_id UUID REFERENCES auth_sessions(id) ON DELETE CASCADE,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    purpose VARCHAR(48) NOT NULL,
    operation_hash VARCHAR(64),
    pending_secret BYTEA,
    attempts INTEGER NOT NULL,
    verified BOOLEAN NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX challenges_user_idx ON two_factor_challenges(user_id);
CREATE INDEX challenges_expiry_idx ON two_factor_challenges(expires_at);

ALTER TABLE auth_sessions ADD COLUMN recovery_until TIMESTAMPTZ;
