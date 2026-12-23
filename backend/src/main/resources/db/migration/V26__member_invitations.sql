CREATE TABLE member_invitations (
    id uuid PRIMARY KEY,
    account_id uuid NOT NULL REFERENCES accounts(id),
    invited_by uuid NOT NULL REFERENCES users(id),
    inviter_name varchar(512) NOT NULL,
    email varchar(255) NOT NULL,
    role varchar(16) NOT NULL CHECK (role IN ('MEMBER', 'ADMIN')),
    status varchar(16) NOT NULL CHECK (status IN ('PENDING','ACCEPTED','DECLINED','REVOKED','EXPIRED')),
    accepted_by uuid REFERENCES users(id),
    created_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL,
    responded_at timestamptz,
    revoked_at timestamptz,
    revoked_by uuid REFERENCES users(id),
    last_sent_at timestamptz NOT NULL,
    send_count integer NOT NULL,
    capacity_notified_at timestamptz
);

CREATE UNIQUE INDEX member_invitations_pending ON member_invitations(account_id, email) WHERE status = 'PENDING';
CREATE INDEX member_invitations_history ON member_invitations(account_id, created_at DESC, id DESC);
CREATE INDEX member_invitations_inbox ON member_invitations(email, expires_at) WHERE status = 'PENDING';
CREATE INDEX member_invitations_expiry ON member_invitations(expires_at) WHERE status = 'PENDING';
