-- ============================================================================
-- Custom Design Enquiry System: Database Table, Constraints, Indexes, RLS & Storage
-- ============================================================================

-- 1. Create enquiries table
CREATE TABLE IF NOT EXISTS public.enquiries (
  id                     TEXT PRIMARY KEY,
  enquiry_number         TEXT NOT NULL UNIQUE,
  submission_id          TEXT NOT NULL UNIQUE,
  full_name              TEXT NOT NULL,
  email                  TEXT NOT NULL,
  phone                  TEXT NOT NULL,
  organisation           TEXT NOT NULL DEFAULT '',
  order_quantity         TEXT NOT NULL,
  sizes_breakdown        TEXT NOT NULL DEFAULT '',
  additional_notes       TEXT NOT NULL DEFAULT '',
  product_details        JSONB NOT NULL DEFAULT '{}'::jsonb,
  design_configuration   JSONB NOT NULL DEFAULT '{}'::jsonb,
  generated_sample_urls  JSONB NOT NULL DEFAULT '[]'::jsonb,
  reference_image_urls   JSONB NOT NULL DEFAULT '[]'::jsonb,
  enquiry_status         TEXT NOT NULL DEFAULT 'New'
    CHECK (enquiry_status IN ('New', 'Contacted', 'In Progress', 'Quotation Sent', 'Completed', 'Rejected')),
  email_delivery_status  TEXT NOT NULL DEFAULT 'Pending'
    CHECK (email_delivery_status IN ('Pending', 'Sent', 'Failed')),
  email_delivery_error   TEXT NOT NULL DEFAULT '',
  email_message_id       TEXT NOT NULL DEFAULT '',
  email_attempts         INTEGER NOT NULL DEFAULT 0,
  last_email_attempt_at  TIMESTAMPTZ NULL,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Performance Indexes
CREATE INDEX IF NOT EXISTS enquiries_email_idx ON public.enquiries (email);
CREATE INDEX IF NOT EXISTS enquiries_status_idx ON public.enquiries (enquiry_status);
CREATE INDEX IF NOT EXISTS enquiries_email_status_idx ON public.enquiries (email_delivery_status);
CREATE INDEX IF NOT EXISTS enquiries_created_at_idx ON public.enquiries (created_at DESC);

-- 3. Enable Row Level Security (RLS)
-- Public anon / unauthenticated REST requests are denied by default.
-- Only service_role / authenticated server-side backend (Prisma / Direct Postgres) can access records.
ALTER TABLE public.enquiries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Deny public access to enquiries" ON public.enquiries;
CREATE POLICY "Deny public access to enquiries"
  ON public.enquiries
  FOR ALL
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);

-- 4. Private Storage Bucket for Customer Generated Samples & Reference Images
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'custom-enquiries',
  'custom-enquiries',
  false,
  10485760, -- 10 MB per file
  ARRAY['image/png', 'image/jpeg', 'image/webp']::text[]
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 10485760,
  allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/webp']::text[];

-- Storage RLS: deny direct anonymous/public reads or writes; server service role manages objects.
DROP POLICY IF EXISTS "Deny public access to custom-enquiries storage" ON storage.objects;
CREATE POLICY "Deny public access to custom-enquiries storage"
  ON storage.objects
  FOR ALL
  TO anon, authenticated
  USING (bucket_id <> 'custom-enquiries')
  WITH CHECK (bucket_id <> 'custom-enquiries');
