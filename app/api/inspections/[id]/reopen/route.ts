import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getUserFromRequest } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUserFromRequest(req);
    if (!user) {
      return NextResponse.json(
        { error: 'Authentication required' },
        {
          status: 401,
          headers: { 'Cache-Control': 'private, no-store, max-age=0, must-revalidate' },
        }
      );
    }

    const { id } = await params;
    const body = await req.json();
    const { changeReason, performedByName = user.name || 'QA Supervisor' } = body;

    if (!changeReason || changeReason.trim() === '') {
      return NextResponse.json(
        { error: 'A valid Reason for Change is mandatory when reopening a finalized inspection.' },
        {
          status: 400,
          headers: { 'Cache-Control': 'private, no-store, max-age=0, must-revalidate' },
        }
      );
    }

    const inspection = await prisma.inspection.findUnique({
      where: { id },
    });

    if (!inspection) {
      return NextResponse.json(
        { error: 'Inspection record not found' },
        {
          status: 404,
          headers: { 'Cache-Control': 'private, no-store, max-age=0, must-revalidate' },
        }
      );
    }

    // Role check: Only owner or admin can reopen
    if (inspection.userId && inspection.userId !== user.id && user.role !== 'admin') {
      return NextResponse.json(
        { error: 'Forbidden: You do not have permission to reopen this inspection' },
        {
          status: 403,
          headers: { 'Cache-Control': 'private, no-store, max-age=0, must-revalidate' },
        }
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

    return NextResponse.json(
      {
        success: true,
        nextVersion,
        inspection: updatedInspection,
        message: `Inspection ${inspection.inspectionNumber} reopened for Version ${nextVersion}`,
      },
      { headers: { 'Cache-Control': 'private, no-store, max-age=0, must-revalidate' } }
    );
  } catch (error: any) {
    console.error('Error reopening inspection:', error);
    return NextResponse.json(
      { error: error.message || 'Reopen failed' },
      { status: 500, headers: { 'Cache-Control': 'private, no-store, max-age=0, must-revalidate' } }
    );
  }
}
