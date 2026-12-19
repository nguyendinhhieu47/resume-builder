-- Re-establishes the row-level-security role and grants of migration 0007
-- (ezcv_user_scope) for a restore from backup. Idempotent: run it BEFORE
-- pg_restore (creates the role, which the restored policies reference) and
-- again AFTER it (grants on the restored tables; also repairs dumps taken with
-- --no-privileges). Connect as the role the API uses (`postgres` on Supabase):
--
--   psql "$DATABASE_DIRECT_URL" -v ON_ERROR_STOP=1 -f deploy/postgres/user-scope-grants.sql
--
-- Keep in sync with backend/migrations/0007_user_scope_rls.sql.

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ezcv_user_scope') THEN
        BEGIN
            CREATE ROLE ezcv_user_scope NOLOGIN;
        EXCEPTION WHEN duplicate_object OR unique_violation THEN
            NULL;
        END;
    END IF;
END $$;

-- The API connects as this user and must be allowed to SET ROLE ezcv_user_scope.
DO $$
BEGIN
    GRANT ezcv_user_scope TO CURRENT_USER;
EXCEPTION WHEN unique_violation THEN
    NULL;
END $$;

GRANT USAGE ON SCHEMA public TO ezcv_user_scope;

-- Table grants only for the tables that exist yet (none before pg_restore).
DO $$
DECLARE
    t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['users', 'documents', 'document_versions', 'job_applications', 'agent_tokens', 'agent_audit_logs']
    LOOP
        IF to_regclass('public.' || t) IS NOT NULL THEN
            EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO ezcv_user_scope', t);
        END IF;
    END LOOP;
END $$;

-- Expected after the restore: can_set_role = true, granted_tables = 6, policies = 6.
SELECT
    pg_has_role(current_user, 'ezcv_user_scope', 'SET') AS can_set_role,
    (SELECT count(*) FROM information_schema.role_table_grants
      WHERE grantee = 'ezcv_user_scope' AND table_schema = 'public' AND privilege_type = 'SELECT') AS granted_tables,
    (SELECT count(*) FROM pg_policies
      WHERE schemaname = 'public' AND policyname = 'user_scope_own_rows') AS policies;
