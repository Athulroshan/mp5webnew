-- Add forced password change flag for temporary passwords set by Super Admin
ALTER TABLE public."User"
  ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT false;
