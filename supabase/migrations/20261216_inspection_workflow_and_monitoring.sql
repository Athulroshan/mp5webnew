-- ============================================================================
-- MPSS Inspection Digitization Platform: Role-Based Workflow, Status Tracking,
-- Inspection Enquiry & Admin Monitoring Migration
-- Safe to run multiple times (idempotent) without deleting any existing data.
-- ============================================================================

-- 1. Extend "Inspection" with workflow ownership, assignment & non-destructive timestamps
ALTER TABLE public."Inspection"
  ADD COLUMN IF NOT EXISTS created_by_id TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS created_by_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS assigned_inspector_id TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS assigned_inspector_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS started_by_id TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS started_by_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS on_hold_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS hold_reason TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS resumed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS completed_by_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS enquiry_id TEXT NOT NULL DEFAULT '';

ALTER TABLE public."Inspection"
  ALTER COLUMN status SET DEFAULT 'NOT STARTED';

-- Backfill legacy statuses cleanly onto the 4 standardized workflow statuses:
-- NOT STARTED | IN PROGRESS | ON HOLD | COMPLETED
UPDATE public."Inspection"
SET
  status = 'COMPLETED',
  completed_at = COALESCE(completed_at, "finalizedAt", "updatedAt", "createdAt"),
  completed_by_name = CASE WHEN completed_by_name = '' THEN COALESCE("finalizedBy", '') ELSE completed_by_name END,
  started_at = COALESCE(started_at, "createdAt"),
  created_by_id = CASE WHEN created_by_id = '' THEN COALESCE("userId", '') ELSE created_by_id END,
  assigned_inspector_id = CASE WHEN assigned_inspector_id = '' THEN COALESCE("userId", '') ELSE assigned_inspector_id END,
  assigned_inspector_name = CASE WHEN assigned_inspector_name = '' THEN COALESCE("inspectorName", '') ELSE assigned_inspector_name END
WHERE UPPER(status) IN ('FINALIZED', 'COMPLETED');

UPDATE public."Inspection"
SET
  status = 'IN PROGRESS',
  started_at = COALESCE(started_at, "createdAt"),
  created_by_id = CASE WHEN created_by_id = '' THEN COALESCE("userId", '') ELSE created_by_id END,
  assigned_inspector_id = CASE WHEN assigned_inspector_id = '' THEN COALESCE("userId", '') ELSE assigned_inspector_id END,
  assigned_inspector_name = CASE WHEN assigned_inspector_name = '' THEN COALESCE("inspectorName", '') ELSE assigned_inspector_name END
WHERE UPPER(status) IN ('DRAFT', 'READY_FOR_REVIEW', 'REVISED');

CREATE INDEX IF NOT EXISTS inspection_status_idx ON public."Inspection" (status);
CREATE INDEX IF NOT EXISTS inspection_assigned_idx ON public."Inspection" (assigned_inspector_id);
CREATE INDEX IF NOT EXISTS inspection_user_idx ON public."Inspection" ("userId");
CREATE INDEX IF NOT EXISTS inspection_enquiry_idx ON public."Inspection" (enquiry_id);
CREATE INDEX IF NOT EXISTS inspection_updated_idx ON public."Inspection" ("updatedAt" DESC);

-- 2. Extend "InspectionAuditLog" with actor ID & explicit status transitions
ALTER TABLE public."InspectionAuditLog"
  ADD COLUMN IF NOT EXISTS performed_by_id TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS previous_status TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS new_status TEXT NOT NULL DEFAULT '';

-- 3. Extend "ContactInquiry" with inspection enquiry factory/assignment columns
ALTER TABLE public."ContactInquiry"
  ADD COLUMN IF NOT EXISTS enquiry_category TEXT NOT NULL DEFAULT 'general',
  ADD COLUMN IF NOT EXISTS company_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS factory_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS factory_location TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS inspection_type TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS po_number TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS order_quantity TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS preferred_date TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS assigned_inspector_id TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS assigned_inspector_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS converted_inspection_id TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS converted_inspection_number TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS contact_inquiry_category_idx ON public."ContactInquiry" (enquiry_category);

-- 4. Lock down direct public/anon PostgREST access via RLS on inspection & inquiry tables.
-- Server routes authenticate users and access Postgres via Prisma / service-role client.
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'Inspection',
    'InspectionAuditLog',
    'InspectionVersion',
    'InspectionMeasurement',
    'InspectionDefect',
    'InspectionPhoto',
    'ContactInquiry'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "Deny public access" ON public.%I;', tbl);
    EXECUTE format(
      'CREATE POLICY "Deny public access" ON public.%I FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);',
      tbl
    );
  END LOOP;
END $$;
