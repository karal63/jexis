-- Run once with psql -v public_id='reviewed-public-id' after all servers support V34.
-- The zero UUID identifies this database operation, never an application user.
\set ON_ERROR_STOP on
BEGIN;
SELECT set_config('jexis.bootstrap_public_id', :'public_id', true);
DO $$
DECLARE
    target uuid;
    change_id uuid := gen_random_uuid();
    system_actor constant uuid := '00000000-0000-0000-0000-000000000000';
BEGIN
    SELECT u.id INTO STRICT target FROM users u
    JOIN user_two_factor f ON f.user_id = u.id
    WHERE u.public_id = current_setting('jexis.bootstrap_public_id')
      AND u.is_activated AND NOT u.is_deleted AND NOT u.suspended
      AND EXISTS (SELECT FROM user_roles r WHERE r.user_id = u.id AND r.role = 'ADMIN')
    FOR UPDATE OF u;
    LOCK TABLE user_roles IN SHARE ROW EXCLUSIVE MODE;
    IF EXISTS (SELECT FROM user_roles WHERE role = 'ACCESS_MANAGER')
        OR EXISTS (SELECT FROM admin_staff_changes)
        OR EXISTS (SELECT FROM user_roles WHERE user_id = target AND role NOT IN ('ADMIN','USER','MODERATOR'))
    THEN
        RAISE EXCEPTION 'Staff access already configured';
    END IF;
    INSERT INTO user_roles(user_id, role) VALUES (target, 'ACCESS_MANAGER');
    DELETE FROM two_factor_challenges WHERE user_id = target;
    UPDATE auth_sessions SET revoked_at = now() WHERE user_id = target AND revoked_at IS NULL;
    INSERT INTO admin_staff_changes(id, actor_id, target_id, revision, previous_roles, new_roles, reason, created_at)
    VALUES (change_id, system_actor, target, 1, 'ADMIN', 'ACCESS_MANAGER,ADMIN', 'BOOTSTRAP', now());
    INSERT INTO admin_audit_events(id, request_id, actor_id, action, operation, target_id, outcome, reason, operator_reason, created_at)
    VALUES (gen_random_uuid(), change_id, system_actor, 'admin.staff.manage', 'BootstrapAccessManager',
            target, 'SUCCESS', 'AUTHORIZED', 'BOOTSTRAP', now());
END $$;
COMMIT;
