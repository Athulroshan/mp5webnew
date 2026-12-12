import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getInspectorIdentity, applyVisitorSessionCookie } from '@/lib/auth';
import { isAdminRole } from '@/lib/roles';

export const dynamic = 'force-dynamic';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user, newSessionToken } = await getInspectorIdentity(req);

    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const finalizedBy = body.finalizedBy || user.name || 'QA Supervisor';

    const inspection = await prisma.inspection.findUnique({
      where: { id },
      include: {
        measurements: true,
        defects: true,
        photos: true,
        versions: true,
      },
    });

    if (!inspection) {
      return applyVisitorSessionCookie(
        NextResponse.json(
          { error: 'Inspection record not found' },
          {
            status: 404,
            headers: { 'Cache-Control': 'private, no-store, max-age=0, must-revalidate' },
          }
        ),
        newSessionToken
      );
    }

    // Ownership check: Only owner or admin (full access) can finalize
    if (inspection.userId !== user.id && !isAdminRole(user.role)) {
      return applyVisitorSessionCookie(
        NextResponse.json(
          { error: 'Forbidden: You do not have permission to finalize this inspection' },
          {
            status: 403,
            headers: { 'Cache-Control': 'private, no-store, max-age=0, must-revalidate' },
          }
        ),
        newSessionToken
      );
    }

    const currentVersion = inspection.currentVersion || 1;

    // Update status to finalized
    const updatedInspection = await prisma.inspection.update({
      where: { id },
      data: {
        status: 'FINALIZED',
        finalizedAt: new Date(),
        finalizedBy,
      },
    });

    // Check if version record already exists for currentVersion
    const existingVersion = await prisma.inspectionVersion.findFirst({
      where: { inspectionId: id, versionNumber: currentVersion },
    });

    if (!existingVersion) {
      await prisma.inspectionVersion.create({
        data: {
          inspectionId: id,
          versionNumber: currentVersion,
          excelFilePath: inspection.excelFilePath || '',
          changeReason: currentVersion === 1 ? 'Initial inspection finalization' : 'Updated inspection finalization',
          createdByName: finalizedBy,
          inspectionPayload: JSON.stringify(inspection),
        },
      });
    }

    // Add Audit Log
    await prisma.inspectionAuditLog.create({
      data: {
        inspectionId: id,
        versionNumber: currentVersion,
        action: 'FINALIZED',
        performedByName: finalizedBy,
        details: `Finalized Version ${currentVersion} for PO: ${inspection.poNumber}`,
      },
    });

    return applyVisitorSessionCookie(
      NextResponse.json(
        {
          success: true,
          inspection: updatedInspection,
          message: `Inspection ${inspection.inspectionNumber} Version ${currentVersion} finalized successfully`,
        },
        { headers: { 'Cache-Control': 'private, no-store, max-age=0, must-revalidate' } }
      ),
      newSessionToken
    );
  } catch (error: any) {
    console.error('Error finalizing inspection:', error);
    return NextResponse.json(
      { error: error.message || 'Finalization failed' },
      { status: 500, headers: { 'Cache-Control': 'private, no-store, max-age=0, must-revalidate' } }
    );
  }
}
