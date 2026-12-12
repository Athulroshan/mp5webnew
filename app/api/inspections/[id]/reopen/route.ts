import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getInspectorIdentity, applyVisitorSessionCookie } from '@/lib/auth';
import { isAdminRole } from '@/lib/roles';

export const dynamic = 'force-dynamic';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user, newSessionToken } = await getInspectorIdentity(req);

    const { id } = await params;
    const body = await req.json();
    const { changeReason, performedByName = user.name || 'QA Supervisor' } = body;

    if (!changeReason || changeReason.trim() === '') {
      return applyVisitorSessionCookie(
        NextResponse.json(
          { error: 'A valid Reason for Change is mandatory when reopening a finalized inspection.' },
          {
            status: 400,
            headers: { 'Cache-Control': 'private, no-store, max-age=0, must-revalidate' },
          }
        ),
        newSessionToken
      );
    }

    const inspection = await prisma.inspection.findUnique({
      where: { id },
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

    // Ownership check: Only owner or admin (full access) can reopen
    if (inspection.userId !== user.id && !isAdminRole(user.role)) {
      return applyVisitorSessionCookie(
        NextResponse.json(
          { error: 'Forbidden: You do not have permission to reopen this inspection' },
          {
            status: 403,
            headers: { 'Cache-Control': 'private, no-store, max-age=0, must-revalidate' },
          }
        ),
        newSessionToken
      );
    }

    const currentVer = inspection.currentVersion || 1;
    const nextVersion = currentVer + 1;

    // Snapshot version N before creating version N+1
    const fullInspectionWithRelations = await prisma.inspection.findUnique({
      where: { id },
      include: { measurements: true, defects: true, photos: true },
    });

    await prisma.inspectionVersion.create({
      data: {
        inspectionId: id,
        versionNumber: currentVer,
        excelFilePath: inspection.excelFilePath || '',
        changeReason: changeReason,
        createdByName: performedByName,
        inspectionPayload: JSON.stringify(fullInspectionWithRelations),
      },
    });

    const updatedInspection = await prisma.inspection.update({
      where: { id },
      data: {
        status: 'REVISED',
        currentVersion: nextVersion,
      },
    });

    await prisma.inspectionAuditLog.create({
      data: {
        inspectionId: id,
        versionNumber: nextVersion,
        action: 'REVISION_CREATED',
        performedByName,
        details: `Reopened inspection for revision. Created Version ${nextVersion}. Reason: ${changeReason}`,
      },
    });

    return applyVisitorSessionCookie(
      NextResponse.json(
        {
          success: true,
          nextVersion,
          inspection: updatedInspection,
          message: `Inspection ${inspection.inspectionNumber} reopened for Version ${nextVersion}`,
        },
        { headers: { 'Cache-Control': 'private, no-store, max-age=0, must-revalidate' } }
      ),
      newSessionToken
    );
  } catch (error: any) {
    console.error('Error reopening inspection:', error);
    return NextResponse.json(
      { error: error.message || 'Reopen failed' },
      { status: 500, headers: { 'Cache-Control': 'private, no-store, max-age=0, must-revalidate' } }
    );
  }
}
