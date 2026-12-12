-- ============================================================================
-- Add Customer Acknowledgement Email Tracking to public.enquiries
-- Allows independent status, error logging, and safe retry without duplicates
-- ============================================================================

ALTER TABLE public.enquiries
  ADD COLUMN IF NOT EXISTS customer_ack_status TEXT NOT NULL DEFAULT 'Pending'
    CHECK (customer_ack_status IN ('Pending', 'Sent', 'Failed')),
  ADD COLUMN IF NOT EXISTS customer_ack_error TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS customer_ack_message_id TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS customer_ack_attempts INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_customer_ack_at TIMESTAMPTZ NULL;

CREATE INDEX IF NOT EXISTS enquiries_customer_ack_status_idx
  ON public.enquiries (customer_ack_status);
