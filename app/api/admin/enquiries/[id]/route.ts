import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const VALID_STATUSES = [
  'New',
  'Under Review',
  'Contacted',
  'In Progress',
  'Completed',
  'Rejected',
] as const;

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAdmin(req);
  if (error) return error;

  try {
    const { id } = await params;
    const enquiry = await prisma.customEnquiry.findUnique({ where: { id } });

    if (!enquiry) {
      return NextResponse.json(
        { success: false, error: 'Enquiry not found' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { success: true, enquiry },
      { headers: { 'Cache-Control': 'private, no-store, max-age=0, must-revalidate' } }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to load enquiry' },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAdmin(req);
  if (error) return error;

  try {
    const { id } = await params;
    const body = await req.json();
    const enquiryStatus = typeof body.enquiryStatus === 'string' ? body.enquiryStatus.trim() : '';

    if (!VALID_STATUSES.includes(enquiryStatus as any)) {
      return NextResponse.json(
        {
          success: false,
          error: `Invalid status. Allowed: ${VALID_STATUSES.join(', ')}`,
        },
        { status: 400 }
      );
    }

    const updated = await prisma.customEnquiry.update({
      where: { id },
      data: { enquiryStatus },
    });

    return NextResponse.json(
      { success: true, enquiry: updated },
      { headers: { 'Cache-Control': 'private, no-store, max-age=0, must-revalidate' } }
    );
  } catch (err: any) {
    console.error('[ADMIN ENQUIRY PATCH ERROR]', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to update enquiry status' },
      { status: 500 }
    );
  }
}
