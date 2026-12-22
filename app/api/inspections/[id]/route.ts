import { NextResponse } from "next/server";
import { isPrismaCircuitOpen, prisma, prismaOrFallback } from "@/lib/prisma";
import { requireStaff } from "@/lib/auth";
import { isAdminRole } from "@/lib/roles";
import {
  canAccessInspectionRecord,
  enrichInspectionRecord,
  mergeShipmentDetailsWithWorkflow,
  normalizeInspectionStatus,
} from "@/lib/inspection-workflow";
import {
  checkInspectionNumberConflict,
  findInspectionByIdWithFallback,
  NO_STORE_HEADERS,
  recordInspectionAudit,
} from "@/lib/inspection-service";
import { sbUpdateInspection } from "@/lib/supabase-inspections";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireStaff(req);
  if (error) return error;

  try {
    const { id } = await params;
    const inspection = await findInspectionByIdWithFallback(id);

    if (!inspection) {
      return NextResponse.json(
        { error: "Inspection not found" },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    if (!canAccessInspectionRecord(inspection, user!)) {
      return NextResponse.json(
        { error: "Forbidden: You do not have permission to view this inspection" },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const formattedMeasurements = (inspection.measurements || []).map((m: any) => ({
      ...m,
      actualValues:
        typeof m.actualValues === "string"
          ? JSON.parse(m.actualValues || "[]")
          : m.actualValues || [],
    }));

    const isCompleted = inspection.status === "COMPLETED";

    return NextResponse.json(
      {
        inspection: {
          ...inspection,
          isReadOnly:
            isCompleted ||
            (!isAdminRole(user!.role) &&
              inspection.userId !== user!.id &&
              inspection.assignedInspectorId !== user!.id),
          measurements: formattedMeasurements,
          itemsToCheck:
            typeof inspection.itemsToCheck === "string"
              ? JSON.parse(inspection.itemsToCheck || "[]")
              : inspection.itemsToCheck || [],
          shipmentDetails:
            typeof inspection.shipmentDetails === "string"
              ? JSON.parse(inspection.shipmentDetails || "{}")
              : inspection.shipmentDetails || {},
          cartonDetails:
            typeof inspection.cartonDetails === "string"
              ? JSON.parse(inspection.cartonDetails || "[]")
              : inspection.cartonDetails || [],
          capDetails:
            typeof inspection.capDetails === "string"
              ? JSON.parse(inspection.capDetails || "[]")
              : inspection.capDetails || [],
        },
        currentUserId: user!.id,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    console.error("Error fetching inspection:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to fetch inspection" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireStaff(req);
  if (error) return error;

  try {
    const { id } = await params;
    const body = await req.json();

    const existing = await findInspectionByIdWithFallback(id);
    if (!existing) {
      return NextResponse.json(
        { error: "Inspection not found" },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    if (!canAccessInspectionRecord(existing, user!)) {
      return NextResponse.json(
        { error: "Forbidden: You do not have permission to modify this inspection" },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const currentStatus = normalizeInspectionStatus(existing.status);
    if (currentStatus === "COMPLETED") {
      return NextResponse.json(
        {
          error:
            "This inspection report is COMPLETED and locked against accidental edits. An Admin must reopen it first.",
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    const {
      inspectionNumber,
      poNumber,
      poQuantity,
      inspectionQuantity,
      factoryName,
      agentName,
      season,
      buyerBrand,
      styleNumber,
      productDescription,
      inspectionDate,
      inspectorName,
      visualAuditResult,
      packingAuditResult,
      overallResult,
      comments,
      itemsToCheck = [],
      shipmentDetails = {},
      cartonDetails = [],
      capDetails = [],
      measurements = [],
      defects = [],
      photos = [],
      currentVersion,
    } = body;

    let finalInspectionNumber = existing.inspectionNumber;
    if (
      inspectionNumber !== undefined &&
      String(inspectionNumber).trim() !== "" &&
      String(inspectionNumber).trim() !== existing.inspectionNumber
    ) {
      const candidate = String(inspectionNumber).trim();
      const hasConflict = await checkInspectionNumberConflict(candidate, id);
      if (hasConflict) {
        return NextResponse.json(
          { error: `Report Number "${candidate}" is already in use by another inspection report.` },
          { status: 409, headers: NO_STORE_HEADERS }
        );
      }
      finalInspectionNumber = candidate;
    }

    const mergedShipment = shipmentDetails
      ? mergeShipmentDetailsWithWorkflow(shipmentDetails, existing.workflow || {})
      : existing.shipmentDetails;

    const updatePayload: Record<string, any> = {
      inspectionNumber: finalInspectionNumber,
      poNumber: poNumber !== undefined ? String(poNumber) : existing.poNumber,
      poQuantity: poQuantity !== undefined ? Number(poQuantity) : existing.poQuantity,
      inspectionQuantity:
        inspectionQuantity !== undefined
          ? Number(inspectionQuantity)
          : existing.inspectionQuantity,
      factoryName: factoryName !== undefined ? String(factoryName) : existing.factoryName,
      agentName: agentName !== undefined ? String(agentName) : existing.agentName,
      season: season !== undefined ? String(season) : existing.season,
      buyerBrand: buyerBrand !== undefined ? String(buyerBrand) : existing.buyerBrand,
      styleNumber: styleNumber !== undefined ? String(styleNumber) : existing.styleNumber,
      productDescription:
        productDescription !== undefined
          ? String(productDescription)
          : existing.productDescription,
      inspectionDate:
        inspectionDate !== undefined ? String(inspectionDate) : existing.inspectionDate,
      inspectorName:
        inspectorName !== undefined ? String(inspectorName) : existing.inspectorName,
      visualAuditResult: visualAuditResult ?? existing.visualAuditResult,
      packingAuditResult: packingAuditResult ?? existing.packingAuditResult,
      overallResult: overallResult ?? existing.overallResult,
      comments: comments !== undefined ? String(comments) : existing.comments,
      itemsToCheck: itemsToCheck
        ? typeof itemsToCheck === "string"
          ? itemsToCheck
          : JSON.stringify(itemsToCheck)
        : existing.itemsToCheck,
      shipmentDetails: mergedShipment,
      cartonDetails: cartonDetails
        ? typeof cartonDetails === "string"
          ? cartonDetails
          : JSON.stringify(cartonDetails)
        : existing.cartonDetails,
      capDetails: capDetails
        ? typeof capDetails === "string"
          ? capDetails
          : JSON.stringify(capDetails)
        : existing.capDetails,
      // Status is strictly controlled via explicit /status or /finalize actions
      status: currentStatus,
      currentVersion:
        currentVersion !== undefined ? Number(currentVersion) : existing.currentVersion,
    };

    await prismaOrFallback(
      () => prisma.inspection.update({ where: { id }, data: updatePayload }),
      () => sbUpdateInspection(id, updatePayload)
    );

    if (!isPrismaCircuitOpen()) {
      try {
        if (Array.isArray(measurements) && measurements.length > 0) {
        await prisma.inspectionMeasurement.deleteMany({ where: { inspectionId: id } });
        await prisma.inspectionMeasurement.createMany({
          data: measurements.map((m: any) => ({
            inspectionId: id,
            measurementPoint: m.measurementPoint || "",
            specRequired: m.specRequired || "",
            tolerance: m.tolerance || "",
            actualValues:
              typeof m.actualValues === "string"
                ? m.actualValues
                : JSON.stringify(m.actualValues || []),
            result: m.result || "PASS",
          })),
        });
      }

      if (Array.isArray(defects) && defects.length > 0) {
        await prisma.inspectionDefect.deleteMany({ where: { inspectionId: id } });
        await prisma.inspectionDefect.createMany({
          data: defects.map((d: any) => ({
            inspectionId: id,
            defectCode: d.defectCode || "",
            description: d.description || "",
            location: d.location || "",
            severity: d.severity || "Major",
            quantity: Number(d.quantity) || 1,
            photoUrl: d.photoUrl || "",
          })),
        });
      }

      if (Array.isArray(photos) && photos.length > 0) {
        await prisma.inspectionPhoto.deleteMany({ where: { inspectionId: id } });
        await prisma.inspectionPhoto.createMany({
          data: photos.map((p: any) => ({
            inspectionId: id,
            type: p.type || "inspection",
            photoUrl: p.photoUrl || "",
            description: p.description || "",
          })),
        });
      }
      } catch {
        // relational tables optional when using REST fallback
      }
    }

    await recordInspectionAudit({
      inspectionId: id,
      versionNumber: existing.currentVersion || 1,
      action: "DRAFT_UPDATED",
      performedById: user!.id,
      performedByName: inspectorName || user!.name || "QA Auditor",
      previousStatus: currentStatus,
      newStatus: currentStatus,
      details: `Updated draft details for PO: ${poNumber || existing.poNumber || "N/A"}`,
    });

    const fullRecord = await findInspectionByIdWithFallback(id);

    return NextResponse.json(
      {
        success: true,
        inspection: fullRecord || enrichInspectionRecord(existing),
        currentUserId: user!.id,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    console.error("[BACKEND ERROR] Error updating inspection:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to update inspection" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireStaff(req);
  if (error) return error;

  try {
    const { id } = await params;
    const existing = await findInspectionByIdWithFallback(id);

    if (!existing) {
      return NextResponse.json(
        { error: "Inspection not found" },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    if (!canAccessInspectionRecord(existing, user!)) {
      return NextResponse.json(
        { error: "Forbidden: You do not have permission to delete this inspection" },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    if (normalizeInspectionStatus(existing.status) === "COMPLETED" && !isAdminRole(user!.role)) {
      return NextResponse.json(
        { error: "Completed inspection reports cannot be deleted by an Inspector." },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    try {
      await prisma.inspection.delete({ where: { id } });
    } catch {
      const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
      const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "").trim();
      if (supabaseUrl && serviceKey) {
        await fetch(`${supabaseUrl}/rest/v1/Inspection?id=eq.${encodeURIComponent(id)}`, {
          method: "DELETE",
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
          },
        });
      }
    }

    return NextResponse.json(
      { success: true, message: "Inspection deleted successfully" },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    console.error("Error deleting inspection:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to delete inspection" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export const PUT = PATCH;
