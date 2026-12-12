export const ENQUIRY_STATUSES = [
  'New',
  'Under Review',
  'Contacted',
  'In Progress',
  'Completed',
  'Rejected',
] as const;

export type EnquiryStatusValue = (typeof ENQUIRY_STATUSES)[number];

/**
 * Shared Prisma `where` builder for searching & filtering enquiries
 * across listing and CSV/Excel exports.
 */
export function buildEnquiryWhereFilter(searchParams: URLSearchParams): Record<string, any> {
  const q = (searchParams.get('q') || '').trim();
  const status = (searchParams.get('status') || '').trim();
  const dateFrom = (searchParams.get('dateFrom') || '').trim();
  const dateTo = (searchParams.get('dateTo') || '').trim();

  const where: Record<string, any> = {};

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
