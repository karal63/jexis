-- Only an authenticator login can establish staff access. Old sessions stay unverified.
ALTER TABLE auth_sessions ADD COLUMN totp_verified BOOLEAN NOT NULL DEFAULT FALSE;
