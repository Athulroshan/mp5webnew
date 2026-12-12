-- ============================================================================
-- MPSS Super Admin, Role Governance, Session Invalidation & RLS Migration
-- Preserves all existing users, enquiries, inspections, products & orders.
-- ============================================================================

ALTER TABLE public."User"
  ADD COLUMN IF NOT EXISTS supabase_uid TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS role_updated_by TEXT,
  ADD COLUMN IF NOT EXISTS role_updated_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS public.role_audit_logs (
  id TEXT PRIMARY KEY,
  target_user_id TEXT NOT NULL,
  target_email TEXT NOT NULL,
  action TEXT NOT NULL,
  previous_role TEXT NOT NULL DEFAULT '',
  new_role TEXT NOT NULL DEFAULT '',
  changed_by_user_id TEXT NOT NULL,
  changed_by_email TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS role_audit_logs_target_idx
  ON public.role_audit_logs (target_user_id);

CREATE INDEX IF NOT EXISTS role_audit_logs_created_idx
  ON public.role_audit_logs (created_at DESC);

-- Enable Row Level Security so public Supabase PostgREST anon/authenticated roles
-- cannot directly read or modify user credentials, roles, or role audit logs.
ALTER TABLE public."User" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Deny public access to users" ON public."User";
CREATE POLICY "Deny public access to users"
  ON public."User"
  FOR ALL
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);

ALTER TABLE public.role_audit_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Deny public access to role audit logs" ON public.role_audit_logs;
CREATE POLICY "Deny public access to role audit logs"
  ON public.role_audit_logs
  FOR ALL
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);
