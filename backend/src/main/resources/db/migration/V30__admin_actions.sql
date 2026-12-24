ALTER TABLE users ADD COLUMN suspended boolean NOT NULL DEFAULT false;
ALTER TABLE admin_audit_events ADD COLUMN operator_reason varchar(48);
