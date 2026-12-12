import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';
import { readEnquiryImageBuffer, StoredEnquiryFile } from '@/lib/enquiry-storage';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { error } = await requireAdmin(req);
  if (error) return error;

  try {
    const { searchParams } = new URL(req.url);
    const enquiryId = (searchParams.get('enquiryId') || '').trim();
    const storagePath = (searchParams.get('path') || '').trim();
    const isDownload = searchParams.get('download') === '1';

    if (!enquiryId || !storagePath) {
      return NextResponse.json(
        { success: false, error: 'Missing enquiryId or file path' },
        { status: 400 }
      );
    }

    const enquiry = await prisma.customEnquiry.findUnique({
      where: { id: enquiryId },
      select: { generatedSampleUrls: true, referenceImageUrls: true },
    });

    if (!enquiry) {
      return NextResponse.json(
        { success: false, error: 'Enquiry not found' },
        { status: 404 }
      );
    }

    const samples = Array.isArray(enquiry.generatedSampleUrls)
      ? (enquiry.generatedSampleUrls as unknown as StoredEnquiryFile[])
      : [];
    const refs = Array.isArray(enquiry.referenceImageUrls)
      ? (enquiry.referenceImageUrls as unknown as StoredEnquiryFile[])
      : [];

    const matched = [...samples, ...refs].find(
      (f) => f?.storagePath === storagePath
    );

    if (!matched) {
      return NextResponse.json(
        { success: false, error: 'File does not belong to the specified enquiry' },
        { status: 403 }
      );
    }

    const { buffer, contentType, filename } = await readEnquiryImageBuffer(storagePath);

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': `${isDownload ? 'attachment' : 'inline'}; filename="${filename}"`,
        'Cache-Control': 'private, no-store, max-age=0, must-revalidate',
      },
    });
  } catch (err: any) {
    console.error('[ADMIN ENQUIRY FILE ERROR]', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to read enquiry file' },
      { status: 500 }
    );
  }
}
