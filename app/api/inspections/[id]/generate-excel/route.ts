import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireStaff } from '@/lib/auth';
import { canAccessInspectionRecord, normalizeInspectionStatus } from '@/lib/inspection-workflow';
import { generateInspectionExcelReport } from '@/lib/excel-generator';
import { sbFindInspectionById, sbUpdateInspection, sbCreateAuditLog } from '@/lib/supabase-inspections';

export const dynamic = 'force-dynamic';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req);
  if (error) return error;

  try {
    const { id } = await params;
    let inspection: any = null;

    try {
      inspection = await prisma.inspection.findUnique({
        where: { id },
        include: {
          measurements: true,
          defects: true,
          photos: true,
        },
      });
    } catch {
      inspection = await sbFindInspectionById(id);
    }

    if (!inspection) {
      return NextResponse.json(
        { error: 'Inspection record not found' },
        {
          status: 404,
          headers: { 'Cache-Control': 'private, no-store, max-age=0, must-revalidate' },
        }
      );
    }

    // Ownership/Assignment check: Only owner, assigned inspector, or admin/superadmin can generate report
    if (!canAccessInspectionRecord(inspection, user!)) {
      return NextResponse.json(
        { error: 'Forbidden: You do not have permission to generate a report for this inspection' },
        {
          status: 403,
          headers: { 'Cache-Control': 'private, no-store, max-age=0, must-revalidate' },
        }
      );
    }

    if (!inspection.inspectionNumber || String(inspection.inspectionNumber).trim() === '') {
      return NextResponse.json(
        { error: 'Inspection report number is missing. A valid permanent Report Number is required for Excel Cell B5.' },
        {
          status: 400,
          headers: { 'Cache-Control': 'private, no-store, max-age=0, must-revalidate' },
        }
      );
    }

    const payload = {
      id: inspection.id,
      inspectionNumber: inspection.inspectionNumber,
      poNumber: inspection.poNumber,
      poQuantity: inspection.poQuantity,
      inspectionQuantity: inspection.inspectionQuantity,
      factoryName: inspection.factoryName,
      agentName: inspection.agentName,
      season: inspection.season,
      buyerBrand: inspection.buyerBrand,
      styleNumber: inspection.styleNumber,
      productDescription: inspection.productDescription,
      inspectionDate: inspection.inspectionDate,
      inspectorName: inspection.inspectorName,
      visualAuditResult: inspection.visualAuditResult,
      packingAuditResult: inspection.packingAuditResult,
      overallResult: inspection.overallResult,
      comments: inspection.comments,
      itemsToCheck: inspection.itemsToCheck ? (typeof inspection.itemsToCheck === 'string' ? JSON.parse(inspection.itemsToCheck) : inspection.itemsToCheck) : [],
      shipmentDetails: inspection.shipmentDetails ? (typeof inspection.shipmentDetails === 'string' ? JSON.parse(inspection.shipmentDetails) : inspection.shipmentDetails) : {},
      cartonDetails: inspection.cartonDetails ? (typeof inspection.cartonDetails === 'string' ? JSON.parse(inspection.cartonDetails) : inspection.cartonDetails) : [],
      capDetails: inspection.capDetails ? (typeof inspection.capDetails === 'string' ? JSON.parse(inspection.capDetails) : inspection.capDetails) : [],
      measurements: (inspection.measurements || []).map((m: any) => ({
        measurementPoint: m.measurementPoint,
        specRequired: m.specRequired,
        tolerance: m.tolerance,
        actualValues: typeof m.actualValues === 'string' ? JSON.parse(m.actualValues) : m.actualValues || [],
        result: m.result,
      })),
      defects: (inspection.defects || []).map((d: any) => ({
        defectCode: d.defectCode,
        description: d.description,
        location: d.location,
        severity: d.severity,
        quantity: d.quantity,
        photoUrl: d.photoUrl,
      })),
      currentVersion: inspection.currentVersion || 1,
      photos: (inspection.photos || []).map((p: any) => ({
        type: p.type as any,
        photoUrl: p.photoUrl,
        description: p.description,
      })),
    };

    const result = await generateInspectionExcelReport(payload);
    const reportUrl = result.url || result.relativeUrl;

    const preservedStatus = normalizeInspectionStatus(inspection.status);
    try {
      await prisma.inspection.update({
        where: { id },
        data: {
          status: preservedStatus,
          excelFilePath: reportUrl,
        },
      });

      await prisma.inspectionAuditLog.create({
        data: {
          inspectionId: id,
          versionNumber: inspection.currentVersion || 1,
          action: 'REPORT_GENERATED',
          performedByName: inspection.inspectorName || user!.name || 'QA Auditor',
          details: `Generated report file ${result.filename}`,
        },
      });
    } catch {
      await sbUpdateInspection(id, {
        status: preservedStatus,
        excelFilePath: reportUrl,
      });
      await sbCreateAuditLog({
        inspectionId: id,
        versionNumber: inspection.currentVersion || 1,
        action: 'REPORT_GENERATED',
        performedById: user!.id,
        performedByName: inspection.inspectorName || user!.name || 'QA Auditor',
        details: `Generated report file ${result.filename}`,
      }).catch(() => null);
    }

    return NextResponse.json(
      {
        success: true,
        inspectionNumber: inspection.inspectionNumber,
        filename: result.filename,
        downloadUrl: reportUrl,
        pdfUrl: result.relativePdfUrl || reportUrl.replace('.xlsx', '.pdf'),
        version: inspection.currentVersion || 1,
      },
      { headers: { 'Cache-Control': 'private, no-store, max-age=0, must-revalidate' } }
    );
  } catch (error: any) {
    console.error('Error generating Excel report:', error);
    return NextResponse.json(
      { error: error.message || 'Report generation failed' },
      { status: 500, headers: { 'Cache-Control': 'private, no-store, max-age=0, must-revalidate' } }
    );
  }
}
