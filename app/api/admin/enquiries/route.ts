import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';
import {
  buildEnquiryWhereFilter,
  ENQUIRY_CATEGORIES,
  ENQUIRY_STATUSES,
} from '@/lib/enquiry-query';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { error } = await requireAdmin(req);
  if (error) return error;

  try {
    const { searchParams } = new URL(req.url);
    const where = buildEnquiryWhereFilter(searchParams);
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
    const limit = Math.min(
      100,
      Math.max(1, parseInt(searchParams.get('limit') || '20', 10) || 20)
    );
    const skip = (page - 1) * limit;
    const category = (searchParams.get('category') || '').trim();
    const categoryScopeWhere =
      category === ENQUIRY_CATEGORIES.GENERAL_CUSTOMER ||
      category === ENQUIRY_CATEGORIES.CUSTOM_STUDIO
        ? { enquiryCategory: category }
        : {};

    const [enquiries, totalFiltered, groupedStatusCounts, groupedCategoryCounts] =
      await Promise.all([
        prisma.customEnquiry.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        }),
        prisma.customEnquiry.count({ where }),
        prisma.customEnquiry.groupBy({
          by: ['enquiryStatus'],
          where: categoryScopeWhere,
          _count: { _all: true },
        }),
        prisma.customEnquiry.groupBy({
          by: ['enquiryCategory'],
          _count: { _all: true },
        }),
      ]);

    const statusCounts: Record<string, number> = {};
    let total = 0;
    for (const s of ENQUIRY_STATUSES) {
      statusCounts[s] = 0;
    }
    for (const row of groupedStatusCounts) {
      statusCounts[row.enquiryStatus] = row._count._all;
      total += row._count._all;
    }

    const categoryCounts: Record<string, number> = {
      [ENQUIRY_CATEGORIES.GENERAL_CUSTOMER]: 0,
      [ENQUIRY_CATEGORIES.CUSTOM_STUDIO]: 0,
    };
    for (const row of groupedCategoryCounts) {
      categoryCounts[row.enquiryCategory] = row._count._all;
    }

    return NextResponse.json(
      {
        success: true,
        enquiries,
        pagination: {
          page,
          limit,
          totalFiltered,
          totalPages: Math.max(1, Math.ceil(totalFiltered / limit)),
          hasNextPage: skip + enquiries.length < totalFiltered,
          hasPrevPage: page > 1,
        },
        stats: {
          total,
          byStatus: statusCounts,
          byCategory: categoryCounts,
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
