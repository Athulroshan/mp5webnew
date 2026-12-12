import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';
import { buildEnquiryWhereFilter, ENQUIRY_STATUSES } from '@/lib/enquiry-query';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { error } = await requireAdmin(req);
  if (error) return error;

  try {
    const { searchParams } = new URL(req.url);
    const where = buildEnquiryWhereFilter(searchParams);

    const [enquiries, groupedCounts] = await Promise.all([
      prisma.customEnquiry.findMany({
        where,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.customEnquiry.groupBy({
        by: ['enquiryStatus'],
        _count: { _all: true },
      }),
    ]);

    const statusCounts: Record<string, number> = {};
    let total = 0;
    for (const s of ENQUIRY_STATUSES) {
      statusCounts[s] = 0;
    }
    for (const row of groupedCounts) {
      statusCounts[row.enquiryStatus] = row._count._all;
      total += row._count._all;
    }

    return NextResponse.json(
      {
        success: true,
        enquiries,
        stats: {
          total,
          byStatus: statusCounts,
        },
      },
      { headers: { 'Cache-Control': 'private, no-store, max-age=0, must-revalidate' } }
    );
  } catch (err: any) {
    console.error('[ADMIN ENQUIRIES GET ERROR]', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to load enquiries' },
      { status: 500 }
    );
  }
}
