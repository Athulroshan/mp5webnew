import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { sbFindInspectionById } from '@/lib/supabase-inspections';
import fs from 'fs';
import path from 'path';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    let inspection: any = null;

    try {
      inspection = await prisma.inspection.findUnique({
        where: { id },
      });
    } catch {
      inspection = await sbFindInspectionById(id);
    }

    if (!inspection || !inspection.excelFilePath) {
      return NextResponse.json({ error: 'Report file not found or not generated yet' }, { status: 404 });
    }

    const reportPathOrUrl = inspection.excelFilePath;

    // Handle remote Blob / external URLs
    if (reportPathOrUrl.startsWith('http://') || reportPathOrUrl.startsWith('https://')) {
      const cleanUrl = reportPathOrUrl.split('?')[0];
      const filename = path.basename(cleanUrl) || `inspection_${id}.xlsx`;

      try {
        const remoteRes = await fetch(reportPathOrUrl);
        if (remoteRes.ok && remoteRes.body) {
          return new NextResponse(remoteRes.body as any, {
            status: 200,
            headers: {
              'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
              'Content-Disposition': `attachment; filename="${filename}"`,
            },
          });
        }
      } catch (streamErr) {
        console.warn('[DOWNLOAD ROUTE] Direct stream of remote report failed, falling back to 307 redirect:', streamErr);
      }

      // Fallback redirect directly to the Blob storage CDN URL
      return NextResponse.redirect(reportPathOrUrl, 307);
    }

    // Handle local development fallback
    const relativePath = reportPathOrUrl.startsWith('/') ? reportPathOrUrl.slice(1) : reportPathOrUrl;
    const filePath = path.join(process.cwd(), 'public', relativePath);

    if (!fs.existsSync(filePath)) {
      return NextResponse.json({ error: `File missing on server: ${filePath}` }, { status: 404 });
    }

    const fileBuffer = fs.readFileSync(filePath);
    const filename = path.basename(filePath);

    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch (error: any) {
    console.error('Error downloading report:', error);
    return NextResponse.json({ error: error.message || 'Download failed' }, { status: 500 });
  }
}
