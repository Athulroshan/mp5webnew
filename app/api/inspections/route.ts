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
  createNotStartedInspection,
  findInspectionByIdWithFallback,
  loadScopedInspections,
  NO_STORE_HEADERS,
  recordInspectionAudit,
} from "@/lib/inspection-service";
import { sbUpdateInspection } from "@/lib/supabase-inspections";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { user, error } = await requireStaff(req);
  if (error) return error;

  try {
    const { searchParams } = new URL(req.url);
    const statusFilter = searchParams.get("status") || "all";
    const inspectorIdFilter = searchParams.get("inspectorId") || "all";
    const search = searchParams.get("q") || searchParams.get("search") || "";
    const dateFrom = searchParams.get("dateFrom") || "";
    const dateTo = searchParams.get("dateTo") || "";

    const { inspections, summary } = await loadScopedInspections({
      actor: user!,
      statusFilter,
      inspectorIdFilter,
      search,
      dateFrom,
      dateTo,
    });

    return NextResponse.json(
      {
        success: true,
        inspections,
        summary,
        currentUserId: user!.id,
        userRole: user!.role,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    console.error("Error fetching inspections:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to fetch inspections" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(req: Request) {
  const { user, error } = await requireStaff(req);
  if (error) return error;

  try {
    const body = await req.json();
    const {
      id,
      action,
      inspectionNumber: providedInspectionNumber,
      poNumber = "",
      poQuantity = 0,
      inspectionQuantity = 0,
      factoryName = "",
      agentName = "",
      season = "",
      buyerBrand = "",
      styleNumber = "",
      productDescription = "",
      inspectionDate = new Date().toISOString().split("T")[0],
      inspectorName = "",
      assignedInspectorId = "",
      assignedInspectorName = "",
      visualAuditResult = "PASS",
      packingAuditResult = "PASS",
      overallResult = "PASS",
      comments = "",
      itemsToCheck = [],
      shipmentDetails = {},
      cartonDetails = [],
      capDetails = [],
      measurements = [],
      defects = [],
      photos = [],
      enquiryId = "",
    } = body;

    // 1. Update existing inspection draft if `id` is supplied and found
    if (id) {
      const existing = await findInspectionByIdWithFallback(id);
      if (existing) {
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
                "This inspection is COMPLETED and locked. Only an Administrator can reopen it for revision.",
            },
            { status: 409, headers: NO_STORE_HEADERS }
          );
        }

        let finalInspectionNumber = existing.inspectionNumber;
        if (
          providedInspectionNumber &&
          String(providedInspectionNumber).trim() !== "" &&
          String(providedInspectionNumber).trim() !== existing.inspectionNumber
        ) {
          const candidate = String(providedInspectionNumber).trim();
          const hasConflict = await checkInspectionNumberConflict(candidate, id);
          if (hasConflict) {
            return NextResponse.json(
              {
                error: `Report Number "${candidate}" is already in use by another inspection report.`,
              },
              { status: 409, headers: NO_STORE_HEADERS }
            );
          }
          finalInspectionNumber = candidate;
        }

        const mergedShipment = mergeShipmentDetailsWithWorkflow(
          shipmentDetails,
          existing.workflow || {}
        );

        const updateData: Record<string, any> = {
          inspectionNumber: finalInspectionNumber,
          poNumber: poNumber ?? "",
          poQuantity: Number(poQuantity) || 0,
          inspectionQuantity: Number(inspectionQuantity) || 0,
          factoryName: factoryName ?? "",
          agentName: agentName ?? "",
          season: season ?? "",
          buyerBrand: buyerBrand ?? "",
          styleNumber: styleNumber ?? "",
          productDescription: productDescription ?? "",
          inspectionDate: inspectionDate || new Date().toISOString().split("T")[0],
          inspectorName: inspectorName ?? existing.inspectorName ?? "",
          visualAuditResult: visualAuditResult ?? "PASS",
          packingAuditResult: packingAuditResult ?? "PASS",
          overallResult: overallResult ?? "PASS",
          comments: comments ?? "",
          itemsToCheck:
            typeof itemsToCheck === "string" ? itemsToCheck : JSON.stringify(itemsToCheck),
          shipmentDetails: mergedShipment,
          cartonDetails:
            typeof cartonDetails === "string"
              ? cartonDetails
              : JSON.stringify(cartonDetails),
          capDetails:
            typeof capDetails === "string" ? capDetails : JSON.stringify(capDetails),
          // Never auto-promote NOT STARTED -> IN PROGRESS on background draft save
          status: currentStatus,
        };

        await prismaOrFallback(
          () => prisma.inspection.update({ where: { id }, data: updateData }),
          () => sbUpdateInspection(id, updateData)
        );

        if (!isPrismaCircuitOpen()) {
          try {
            await prisma.inspectionMeasurement.deleteMany({ where: { inspectionId: id } });
            if (Array.isArray(measurements) && measurements.length > 0) {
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

            await prisma.inspectionDefect.deleteMany({ where: { inspectionId: id } });
            if (Array.isArray(defects) && defects.length > 0) {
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

            await prisma.inspectionPhoto.deleteMany({ where: { inspectionId: id } });
            if (Array.isArray(photos) && photos.length > 0) {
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
            // relational sync best-effort when using REST fallback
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
          details: `Saved inspection data for PO: ${poNumber || existing.poNumber || "N/A"}`,
        });

        const fresh = await findInspectionByIdWithFallback(id);
        return NextResponse.json(
          {
            success: true,
            inspection: fresh || enrichInspectionRecord(existing),
            currentUserId: user!.id,
          },
          { headers: NO_STORE_HEADERS }
        );
      }
    }

    // 2. Create brand-new inspection -> ALWAYS starts strictly in NOT STARTED
    // Admins can assign to any active inspector; Inspectors default to themselves.
    const assignedId = isAdminRole(user!.role)
      ? assignedInspectorId || ""
      : assignedInspectorId || user!.id;
    const assignedName = isAdminRole(user!.role)
      ? assignedInspectorName || ""
      : assignedInspectorName || user!.name || user!.email;

    const createdResult = await createNotStartedInspection({
      actor: user!,
      inspectionNumber: providedInspectionNumber,
      poNumber,
      poQuantity: Number(poQuantity) || 0,
      inspectionQuantity: Number(inspectionQuantity) || 0,
      factoryName,
      buyerBrand,
      styleNumber,
      productDescription,
      inspectionDate,
      inspectorName,
      assignedInspectorId: assignedId,
      assignedInspectorName: assignedName,
      comments,
      shipmentDetails:
        typeof shipmentDetails === "string"
          ? JSON.parse(shipmentDetails || "{}")
          : shipmentDetails || {},
      enquiryId,
    });

    if ("error" in createdResult && createdResult.error) {
      return NextResponse.json(
        { error: createdResult.error },
        { status: createdResult.statusCode || 400, headers: NO_STORE_HEADERS }
      );
    }

    const createdInspection = createdResult.inspection;
    if (action !== "create" && id) {
      // Nothing extra; status stays NOT STARTED until Inspector clicks "Start Inspection"
    }

    return NextResponse.json(
      {
        success: true,
        inspection: createdInspection,
        currentUserId: user!.id,
      },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    console.error("[BACKEND ERROR] Error creating/saving inspection:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to save inspection" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
