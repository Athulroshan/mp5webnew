import crypto from 'crypto';

export const ENQUIRY_STATUSES = [
  'New',
  'Under Review',
  'Contacted',
  'In Progress',
  'Completed',
  'Rejected',
] as const;

export type EnquiryStatusValue = (typeof ENQUIRY_STATUSES)[number];

export const ENQUIRY_CATEGORIES = {
  GENERAL_CUSTOMER: 'general_customer',
  CUSTOM_STUDIO: 'custom_studio',
} as const;

export const CUSTOMER_ENQUIRY_TYPES = [
  'Product Enquiry',
  'Manufacturing Enquiry',
  'Bulk Order',
  'Customisation',
  'General Enquiry',
  'Other',
] as const;

export function sanitizeEnquiryText(value: unknown, maxLength = 500): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);
}

export function generateEnquiryNumber(prefix = 'ENQ'): string {
  const now = new Date();
  const datePart = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .format(now)
    .replace(/-/g, '');
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${prefix}-${datePart}-${rand}`;
}

/**
 * Shared Prisma `where` builder for searching & filtering enquiries
 * across listing and CSV/Excel exports.
 */
export function buildEnquiryWhereFilter(searchParams: URLSearchParams): Record<string, any> {
  const q = (searchParams.get('q') || '').trim();
  const status = (searchParams.get('status') || '').trim();
  const category = (searchParams.get('category') || '').trim();
  const enquiryType = (searchParams.get('enquiryType') || '').trim();
  const dateFrom = (searchParams.get('dateFrom') || '').trim();
  const dateTo = (searchParams.get('dateTo') || '').trim();

  const where: Record<string, any> = {};

  if (
    category === ENQUIRY_CATEGORIES.GENERAL_CUSTOMER ||
    category === ENQUIRY_CATEGORIES.CUSTOM_STUDIO
  ) {
    where.enquiryCategory = category;
  }

  if (enquiryType && enquiryType !== 'all') {
    where.enquiryType = enquiryType;
  }

  if (status && status !== 'all') {
    where.enquiryStatus = status;
  }

  if (q) {
    where.OR = [
      { fullName: { contains: q, mode: 'insensitive' } },
      { email: { contains: q, mode: 'insensitive' } },
      { phone: { contains: q, mode: 'insensitive' } },
      { organisation: { contains: q, mode: 'insensitive' } },
      { enquiryNumber: { contains: q, mode: 'insensitive' } },
      { productOrService: { contains: q, mode: 'insensitive' } },
      { subject: { contains: q, mode: 'insensitive' } },
    ];
  }

  if (dateFrom || dateTo) {
    const createdAt: Record<string, Date> = {};
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateFrom)) {
      const parsedFrom = new Date(`${dateFrom}T00:00:00+05:30`);
      if (!Number.isNaN(parsedFrom.getTime())) {
        createdAt.gte = parsedFrom;
      }
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateTo)) {
      const parsedTo = new Date(`${dateTo}T23:59:59.999+05:30`);
      if (!Number.isNaN(parsedTo.getTime())) {
        createdAt.lte = parsedTo;
      }
    }
    if (Object.keys(createdAt).length > 0) {
      where.createdAt = createdAt;
    }
  }

  return where;
}
