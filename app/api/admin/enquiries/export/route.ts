import { NextRequest, NextResponse } from 'next/server';
import ExcelJS from 'exceljs';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';
import { buildEnquiryWhereFilter } from '@/lib/enquiry-query';
import {
  SIZE_SYSTEM_CONFIG,
  SizeSystem,
  formatStructuredSizesSummary,
} from '@/lib/sizing';

export const dynamic = 'force-dynamic';

function csvCell(value: unknown): string {
  let str = String(value ?? '');
  // Guard CSV formula injection
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export async function GET(req: NextRequest) {
  const { error } = await requireAdmin(req);
  if (error) return error;

  try {
    const { searchParams } = new URL(req.url);
    const format = (searchParams.get('format') || 'csv').toLowerCase();
    const where = buildEnquiryWhereFilter(searchParams);

    const enquiries = await prisma.customEnquiry.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });

    const rows = enquiries.map((e: any) => {
      const prod = (e.productDetails as any) || {};
      const cfg = (e.designConfiguration as any) || {};
      const colors = cfg.colors || {};
      const cNames = cfg.colorsNames || {};
      const hasStructured =
        e.sizeSystem === 'standard' || e.sizeSystem === 'inch';
      const sizeSystemLabel = hasStructured
        ? SIZE_SYSTEM_CONFIG[e.sizeSystem as SizeSystem].label
        : 'Legacy / Free Text';
      const structuredQuantities = hasStructured
        ? formatStructuredSizesSummary(
            e.sizeSystem,
            e.sizeQuantities?.quantities
          ) || e.sizesBreakdown
        : e.sizesBreakdown;

      return {
        enquiryNumber: e.enquiryNumber,
        createdAt: new Intl.DateTimeFormat('en-IN', {
          dateStyle: 'medium',
          timeStyle: 'short',
          timeZone: 'Asia/Kolkata',
        }).format(new Date(e.createdAt)),
        fullName: e.fullName,
        email: e.email,
        phone: e.phone,
        organisation: e.organisation,
        orderQuantity: e.orderQuantity,
        sizeSystem: sizeSystemLabel,
        sizesBreakdown: structuredQuantities,
        productStyle: `${prod.style || ''} (${prod.material || ''})`.trim(),
        colors: `Body: ${cNames.body || colors.body || ''}, Sleeves: ${cNames.sleeves || colors.sleeves || ''}, Collar: ${cNames.collar || colors.collar || ''}`,
        customisation: cfg.customisationSummary || '',
        additionalNotes: e.additionalNotes,
        internalNotes: e.internalNotes || '',
        enquiryStatus: e.enquiryStatus,
      };
    });

    if (format === 'xlsx') {
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Enquiries');
      sheet.columns = [
        { header: 'Enquiry ID', key: 'enquiryNumber', width: 20 },
        { header: 'Submitted At (IST)', key: 'createdAt', width: 24 },
        { header: 'Full Name', key: 'fullName', width: 22 },
        { header: 'Email', key: 'email', width: 26 },
        { header: 'Phone', key: 'phone', width: 16 },
        { header: 'Organisation / School', key: 'organisation', width: 24 },
        { header: 'Order Quantity', key: 'orderQuantity', width: 16 },
        { header: 'Sizing System', key: 'sizeSystem', width: 24 },
        { header: 'Sizes Breakdown', key: 'sizesBreakdown', width: 30 },
        { header: 'Product & Style', key: 'productStyle', width: 28 },
        { header: 'Colours', key: 'colors', width: 32 },
        { header: 'Customisation', key: 'customisation', width: 34 },
        { header: 'Customer Notes', key: 'additionalNotes', width: 34 },
        { header: 'Internal Admin Notes', key: 'internalNotes', width: 30 },
        { header: 'Enquiry Status', key: 'enquiryStatus', width: 16 },
      ];

      sheet.getRow(1).font = { bold: true };
      rows.forEach((r: any) => sheet.addRow(r));

      const buf = await workbook.xlsx.writeBuffer();
      return new NextResponse(new Uint8Array(buf as ArrayBuffer), {
        status: 200,
        headers: {
          'Content-Type':
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': 'attachment; filename="mpss_enquiries.xlsx"',
          'Cache-Control': 'private, no-store, max-age=0, must-revalidate',
        },
      });
    }

    const headers = [
      'Enquiry ID',
      'Submitted At (IST)',
      'Full Name',
      'Email',
      'Phone',
      'Organisation / School',
      'Order Quantity',
      'Sizing System',
      'Sizes Breakdown',
      'Product & Style',
      'Colours',
      'Customisation',
      'Customer Notes',
      'Internal Admin Notes',
      'Enquiry Status',
    ];

    const csvLines = [
      headers.map(csvCell).join(','),
      ...rows.map((r: any) =>
        [
          r.enquiryNumber,
          r.createdAt,
          r.fullName,
          r.email,
          r.phone,
          r.organisation,
          r.orderQuantity,
          r.sizeSystem,
          r.sizesBreakdown,
          r.productStyle,
          r.colors,
          r.customisation,
          r.additionalNotes,
          r.internalNotes,
          r.enquiryStatus,
        ]
          .map(csvCell)
          .join(',')
      ),
    ];

    return new NextResponse(csvLines.join('\r\n'), {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="mpss_enquiries.csv"',
        'Cache-Control': 'private, no-store, max-age=0, must-revalidate',
      },
    });
  } catch (err: any) {
    console.error('[ADMIN ENQUIRY EXPORT ERROR]', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Export failed' },
      { status: 500 }
    );
  }
}
