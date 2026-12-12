import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { error } = await requireAdmin(req);
  if (error) return error;

  try {
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get('q') || '').trim();
    const status = (searchParams.get('status') || '').trim();
    const emailStatus = (searchParams.get('emailStatus') || '').trim();

    const where: any = {};

    if (status && status !== 'all') {
      where.enquiryStatus = status;
    }
    if (emailStatus && emailStatus !== 'all') {
      where.emailDeliveryStatus = emailStatus;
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

    const enquiries = await prisma.customEnquiry.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json(
      { success: true, enquiries },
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
