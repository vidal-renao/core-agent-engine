-- ==================================================
-- Core Agent Engine — Supabase Schema
-- Prefix: cae_ (coexists with other projects in the same DB)
-- ==================================================

-- 1. cae_projects
CREATE TABLE cae_projects (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  name           TEXT        NOT NULL,
  api_key        TEXT        NOT NULL UNIQUE,
  repository_url TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX cae_projects_api_key_idx ON cae_projects (api_key);

-- 2. cae_audit_sessions
CREATE TABLE cae_audit_sessions (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id       UUID        NOT NULL REFERENCES cae_projects(id) ON DELETE CASCADE,
  commit_sha       TEXT,
  branch_name      TEXT,
  status           TEXT        NOT NULL DEFAULT 'pending'
                               CHECK (status IN ('pending', 'running', 'approved', 'rejected')),
  total_iterations INTEGER     NOT NULL DEFAULT 0,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX cae_audit_sessions_project_id_idx ON cae_audit_sessions (project_id);

CREATE OR REPLACE FUNCTION cae_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER cae_audit_sessions_updated_at
  BEFORE UPDATE ON cae_audit_sessions
  FOR EACH ROW EXECUTE FUNCTION cae_set_updated_at();

-- 3. cae_audit_logs
CREATE TABLE cae_audit_logs (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id       UUID        NOT NULL REFERENCES cae_audit_sessions(id) ON DELETE CASCADE,
  iteration_number INTEGER     NOT NULL,
  generated_code   TEXT        NOT NULL,
  auditor_status   TEXT        NOT NULL CHECK (auditor_status IN ('APPROVED', 'REJECTED')),
  auditor_review   TEXT        NOT NULL,
  errors           JSONB       NOT NULL DEFAULT '[]',
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX cae_audit_logs_session_id_idx ON cae_audit_logs (session_id);
