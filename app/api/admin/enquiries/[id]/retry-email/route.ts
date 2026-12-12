import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';
import { deliverPendingEnquiryEmails } from '@/lib/enquiry-service';

export const dynamic = 'force-dynamic';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAdmin(req);
  if (error) return error;

  try {
    const { id } = await params;
    const existing = await prisma.customEnquiry.findUnique({ where: { id } });

    if (!existing) {
      return NextResponse.json(
        { success: false, error: 'Enquiry not found' },
        { status: 404 }
      );
    }

    // Retry company notification (if Sent already, admin explicitly clicked Resend Email so forceCompany resend)
    const dispatch = await deliverPendingEnquiryEmails(existing, undefined, {
      forceCompany: existing.emailDeliveryStatus === 'Sent',
    });
    const updated = dispatch.enquiry;

    if (dispatch.companyEmailResult && !dispatch.companyEmailResult.success) {
      return NextResponse.json(
        {
          success: false,
          enquiry: updated,
          error: dispatch.companyEmailResult.error || 'Company email retry failed',
        },
        { status: dispatch.companyEmailResult.statusCode || 502 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        enquiry: updated,
        message: 'Company notification email sent successfully.',
      },
      { headers: { 'Cache-Control': 'private, no-store, max-age=0, must-revalidate' } }
    );
  } catch (err: any) {
    console.error('[ADMIN ENQUIRY RETRY ERROR]', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Retry failed' },
      { status: 500 }
    );
  }
}
