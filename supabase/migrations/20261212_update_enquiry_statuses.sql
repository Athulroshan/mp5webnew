-- ============================================================================
-- Update Custom Enquiry Status Values
-- Allowed: New, Under Review, Contacted, In Progress, Completed, Rejected
-- ============================================================================

UPDATE public.enquiries
SET enquiry_status = 'Under Review'
WHERE enquiry_status = 'Quotation Sent';

ALTER TABLE public.enquiries
  DROP CONSTRAINT IF EXISTS enquiries_enquiry_status_check;

ALTER TABLE public.enquiries
  ADD CONSTRAINT enquiries_enquiry_status_check
  CHECK (enquiry_status IN ('New', 'Under Review', 'Contacted', 'In Progress', 'Completed', 'Rejected'));
