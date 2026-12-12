-- Add encrypted, short-lived temporary password handover fields (never stores plaintext)
ALTER TABLE public."User"
  ADD COLUMN IF NOT EXISTS temp_handover_cipher TEXT,
  ADD COLUMN IF NOT EXISTS temp_handover_expires_at TIMESTAMPTZ;
