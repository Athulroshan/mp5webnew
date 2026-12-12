-- ============================================================================
-- Switch Custom Design Enquiries to Admin-Only Management (No Email Tracking)
-- Adds private internal_notes column and removes email delivery tracking columns
-- ============================================================================

ALTER TABLE public.enquiries
  ADD COLUMN IF NOT EXISTS internal_notes TEXT NOT NULL DEFAULT '';

DROP INDEX IF EXISTS public.enquiries_email_status_idx;
DROP INDEX IF EXISTS public.enquiries_customer_ack_status_idx;

ALTER TABLE public.enquiries
  DROP COLUMN IF EXISTS email_delivery_status,
  DROP COLUMN IF EXISTS email_delivery_error,
  DROP COLUMN IF EXISTS email_message_id,
  DROP COLUMN IF EXISTS email_attempts,
  DROP COLUMN IF EXISTS last_email_attempt_at,
  DROP COLUMN IF EXISTS customer_ack_status,
  DROP COLUMN IF EXISTS customer_ack_error,
  DROP COLUMN IF EXISTS customer_ack_message_id,
  DROP COLUMN IF EXISTS customer_ack_attempts,
  DROP COLUMN IF EXISTS last_customer_ack_at;
