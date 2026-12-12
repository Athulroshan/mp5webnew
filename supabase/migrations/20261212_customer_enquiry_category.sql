-- ============================================================================
-- Add General Customer Enquiry Support & Document Attachment Types
-- Preserves existing Custom Studio enquiries as category 'custom_studio'
-- ============================================================================

ALTER TABLE public.enquiries
  ADD COLUMN IF NOT EXISTS enquiry_category TEXT NOT NULL DEFAULT 'custom_studio'
    CHECK (enquiry_category IN ('custom_studio', 'general_customer')),
  ADD COLUMN IF NOT EXISTS enquiry_type TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS product_or_service TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS subject TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS enquiries_category_idx
  ON public.enquiries (enquiry_category);

CREATE INDEX IF NOT EXISTS enquiries_type_idx
  ON public.enquiries (enquiry_type);

-- Expand private custom-enquiries bucket to also accept PDF/Word documents
UPDATE storage.buckets
SET allowed_mime_types = ARRAY[
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
]::text[]
WHERE id = 'custom-enquiries';
