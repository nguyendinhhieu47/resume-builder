-- +goose Up
-- Per-user row-level security. User-facing use cases run inside
-- uow.WithinUserTransaction, which does `SET LOCAL ROLE ezcv_user_scope` and
-- sets the transaction-local `app.user_id`; the policies below then hide and
-- protect every other user's rows. System paths (identity, public share, guest
-- merge, maintenance, token authentication, rate limits, idempotency) keep
-- running as the table owner, which bypasses RLS because nothing here uses
-- FORCE ROW LEVEL SECURITY. RLS itself is already enabled on these tables
-- (0003), with no policy for any other role.

-- Roles are cluster-wide: tolerate a concurrent migration of another database
-- creating or granting it at the same time.
-- +goose StatementBegin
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
-- +goose StatementEnd

-- The application connects as the migrating user, which must be allowed to
-- SET ROLE to the scoped role (Postgres 16+ does not give a CREATEROLE user
-- that right on the roles it creates without this grant).
-- +goose StatementBegin
DO $$
BEGIN
    GRANT ezcv_user_scope TO CURRENT_USER;
EXCEPTION WHEN unique_violation THEN
    NULL;
END $$;
-- +goose StatementEnd

GRANT USAGE ON SCHEMA public TO ezcv_user_scope;
GRANT SELECT, INSERT, UPDATE, DELETE ON
    users, documents, document_versions, job_applications, agent_tokens, agent_audit_logs
    TO ezcv_user_scope;

DROP POLICY IF EXISTS user_scope_own_rows ON users;
CREATE POLICY user_scope_own_rows ON users
    FOR ALL TO ezcv_user_scope
    USING (id = NULLIF(current_setting('app.user_id', true), '')::uuid)
    WITH CHECK (id = NULLIF(current_setting('app.user_id', true), '')::uuid);

DROP POLICY IF EXISTS user_scope_own_rows ON documents;
CREATE POLICY user_scope_own_rows ON documents
    FOR ALL TO ezcv_user_scope
    USING (user_id = NULLIF(current_setting('app.user_id', true), '')::uuid)
    WITH CHECK (user_id = NULLIF(current_setting('app.user_id', true), '')::uuid);

DROP POLICY IF EXISTS user_scope_own_rows ON document_versions;
CREATE POLICY user_scope_own_rows ON document_versions
    FOR ALL TO ezcv_user_scope
    USING (EXISTS (
        SELECT 1 FROM documents d
        WHERE d.id = document_id
          AND d.user_id = NULLIF(current_setting('app.user_id', true), '')::uuid
    ))
    WITH CHECK (EXISTS (
        SELECT 1 FROM documents d
        WHERE d.id = document_id
          AND d.user_id = NULLIF(current_setting('app.user_id', true), '')::uuid
    ));

DROP POLICY IF EXISTS user_scope_own_rows ON job_applications;
CREATE POLICY user_scope_own_rows ON job_applications
    FOR ALL TO ezcv_user_scope
    USING (user_id = NULLIF(current_setting('app.user_id', true), '')::uuid)
    WITH CHECK (user_id = NULLIF(current_setting('app.user_id', true), '')::uuid);

DROP POLICY IF EXISTS user_scope_own_rows ON agent_tokens;
CREATE POLICY user_scope_own_rows ON agent_tokens
    FOR ALL TO ezcv_user_scope
    USING (user_id = NULLIF(current_setting('app.user_id', true), '')::uuid)
    WITH CHECK (user_id = NULLIF(current_setting('app.user_id', true), '')::uuid);

DROP POLICY IF EXISTS user_scope_own_rows ON agent_audit_logs;
CREATE POLICY user_scope_own_rows ON agent_audit_logs
    FOR ALL TO ezcv_user_scope
    USING (user_id = NULLIF(current_setting('app.user_id', true), '')::uuid)
    WITH CHECK (user_id = NULLIF(current_setting('app.user_id', true), '')::uuid);

-- +goose Down
-- The role itself is kept: it is cluster-wide and other databases on the same
-- server may still have policies and grants that reference it.
DROP POLICY IF EXISTS user_scope_own_rows ON agent_audit_logs;
DROP POLICY IF EXISTS user_scope_own_rows ON agent_tokens;
DROP POLICY IF EXISTS user_scope_own_rows ON job_applications;
DROP POLICY IF EXISTS user_scope_own_rows ON document_versions;
DROP POLICY IF EXISTS user_scope_own_rows ON documents;
DROP POLICY IF EXISTS user_scope_own_rows ON users;
REVOKE SELECT, INSERT, UPDATE, DELETE ON
    users, documents, document_versions, job_applications, agent_tokens, agent_audit_logs
    FROM ezcv_user_scope;
REVOKE USAGE ON SCHEMA public FROM ezcv_user_scope;
