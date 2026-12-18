-- +goose Up
-- Indexes for foreign keys that cascade or null out on delete; without them every
-- document/token delete scans the referencing table.
CREATE INDEX IF NOT EXISTS idx_job_applications_resume_id
    ON job_applications (resume_id) WHERE resume_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_job_applications_cover_letter_id
    ON job_applications (cover_letter_id) WHERE cover_letter_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_documents_linked_resume_id
    ON documents (linked_resume_id) WHERE linked_resume_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_agent_tokens_document_id
    ON agent_tokens (document_id) WHERE document_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_agent_audit_logs_token_id
    ON agent_audit_logs (token_id) WHERE token_id IS NOT NULL;

-- +goose Down
DROP INDEX IF EXISTS idx_agent_audit_logs_token_id;
DROP INDEX IF EXISTS idx_agent_tokens_document_id;
DROP INDEX IF EXISTS idx_documents_linked_resume_id;
DROP INDEX IF EXISTS idx_job_applications_cover_letter_id;
DROP INDEX IF EXISTS idx_job_applications_resume_id;
