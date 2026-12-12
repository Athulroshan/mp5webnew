import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';
import { CUSTOMER_ENQUIRY_TYPES, ENQUIRY_STATUSES } from '@/lib/enquiry-query';

export const dynamic = 'force-dynamic';

function sanitizeField(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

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
    const updateData: Record<string, any> = {};

    if (body.enquiryStatus !== undefined) {
      const enquiryStatus =
        typeof body.enquiryStatus === 'string' ? body.enquiryStatus.trim() : '';
      if (!ENQUIRY_STATUSES.includes(enquiryStatus as any)) {
        return NextResponse.json(
          {
            success: false,
            error: `Invalid status. Allowed: ${ENQUIRY_STATUSES.join(', ')}`,
          },
          { status: 400 }
        );
      }
      updateData.enquiryStatus = enquiryStatus;
    }

    if (body.internalNotes !== undefined) {
      updateData.internalNotes = sanitizeField(body.internalNotes, 3000);
    }

    if (body.fullName !== undefined) {
      const fullName = sanitizeField(body.fullName, 120);
      if (fullName.length < 2) {
        return NextResponse.json(
          { success: false, error: 'Full Name must be at least 2 characters.' },
          { status: 400 }
        );
      }
      updateData.fullName = fullName;
    }

    if (body.email !== undefined) {
      const email = sanitizeField(body.email, 160);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return NextResponse.json(
          { success: false, error: 'Valid email address is required.' },
          { status: 400 }
        );
      }
      updateData.email = email;
    }

    if (body.phone !== undefined) {
      const phone = sanitizeField(body.phone, 40);
      if (phone.replace(/\D/g, '').length < 7) {
        return NextResponse.json(
          { success: false, error: 'Valid phone number is required.' },
          { status: 400 }
        );
      }
      updateData.phone = phone;
    }

    if (body.organisation !== undefined) {
      updateData.organisation = sanitizeField(body.organisation, 160);
    }

    if (body.orderQuantity !== undefined) {
      const qty = sanitizeField(body.orderQuantity, 60);
      if (!qty) {
        return NextResponse.json(
          { success: false, error: 'Order Quantity cannot be empty.' },
          { status: 400 }
        );
      }
      updateData.orderQuantity = qty;
    }

    if (body.sizesBreakdown !== undefined) {
      updateData.sizesBreakdown = sanitizeField(body.sizesBreakdown, 200);
    }

    if (body.additionalNotes !== undefined) {
      updateData.additionalNotes = sanitizeField(body.additionalNotes, 3000);
    }

    if (body.enquiryType !== undefined) {
      const et = sanitizeField(body.enquiryType, 60);
      if (et && !CUSTOMER_ENQUIRY_TYPES.includes(et as any)) {
        return NextResponse.json(
          { success: false, error: 'Invalid Enquiry Type value.' },
          { status: 400 }
        );
      }
      updateData.enquiryType = et;
    }

    if (body.productOrService !== undefined) {
      updateData.productOrService = sanitizeField(body.productOrService, 160);
    }

    if (body.subject !== undefined) {
      updateData.subject = sanitizeField(body.subject, 200);
    }

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json(
        { success: false, error: 'No valid update fields supplied.' },
        { status: 400 }
      );
    }

    const updated = await prisma.customEnquiry.update({
      where: { id },
      data: updateData,
    });

    return NextResponse.json(
      { success: true, enquiry: updated },
      { headers: { 'Cache-Control': 'private, no-store, max-age=0, must-revalidate' } }
    );
  } catch (err: any) {
    console.error('[ADMIN ENQUIRY PATCH ERROR]', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to update enquiry' },
      { status: 500 }
    );
  }
}
