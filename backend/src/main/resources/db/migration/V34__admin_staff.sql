ALTER TABLE user_roles DROP CONSTRAINT user_roles_role_check;
ALTER TABLE user_roles ADD CONSTRAINT user_roles_role_check
    CHECK (role IN ('USER','MODERATOR','ADMIN','ACCESS_MANAGER','SUPPORT','FINANCE','RISK','OPERATIONS','AUDITOR'));

-- The old collection could contain repeated grants. Preserve each distinct grant once.
DELETE FROM user_roles a USING user_roles b
WHERE a.user_id = b.user_id AND a.role = b.role AND a.ctid > b.ctid;
ALTER TABLE user_roles ADD CONSTRAINT user_roles_unique UNIQUE (user_id, role);
CREATE INDEX user_roles_by_role ON user_roles (role, user_id);

CREATE TABLE admin_staff_changes (
    id uuid PRIMARY KEY,
    actor_id uuid NOT NULL,
    target_id uuid NOT NULL,
    revision bigint NOT NULL CHECK (revision > 0),
    previous_roles varchar(255) NOT NULL,
    new_roles varchar(255) NOT NULL,
    reason varchar(48) NOT NULL,
    created_at timestamptz NOT NULL,
    UNIQUE (target_id, revision)
);
CREATE INDEX admin_staff_recent ON admin_staff_changes (created_at DESC, id);
CREATE TRIGGER admin_staff_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON admin_staff_changes
    FOR EACH STATEMENT EXECUTE FUNCTION reject_audit_log_mutation();
