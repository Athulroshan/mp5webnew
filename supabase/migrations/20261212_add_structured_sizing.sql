-- ============================================================================
-- Add Structured Sizing Columns (size_system, size_quantities) to public.enquiries
-- Preserves all existing enquiry rows (older rows default to '' and '{}')
-- ============================================================================

ALTER TABLE public.enquiries
  ADD COLUMN IF NOT EXISTS size_system TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS size_quantities JSONB NOT NULL DEFAULT '{}'::jsonb;
