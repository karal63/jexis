INSERT INTO plans (id, code, name, description, active, status, created_at)
SELECT '3ed05440-9575-4c33-aa36-a53b966991de', 'enterprise', 'Enterprise',
       NULL, true, 'PUBLISHED', CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM plans WHERE lower(code) = 'enterprise')
ON CONFLICT (code) DO NOTHING;
