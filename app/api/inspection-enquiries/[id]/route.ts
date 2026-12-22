import { NextRequest, NextResponse } from "next/server";
import { prisma, prismaOrFallback } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import {
  createNotStartedInspection,
  findStaffUserById,
  NO_STORE_HEADERS,
  transitionInspectionStatus,
} from "@/lib/inspection-service";
import {
  normalizeInspectionEnquiryStatus,
  parseInspectionEnquiryRecord,
  serializeContactMessageWithMeta,
} from "@/lib/inspection-workflow";
import {
  sbFindContactInquiryById,
  sbUpdateContactInquiry,
} from "@/lib/supabase-inspections";

export const dynamic = "force-dynamic";

/**
 * PATCH /api/inspection-enquiries/[id]
 * Strictly ADMIN / SUPERADMIN: update enquiry status and/or assign an Inspector
 * (which automatically creates or updates a NOT STARTED inspection linked to this enquiry).
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAdmin(req);
  if (error) return error;

  try {
    const { id } = await params;
    const body = await req.json().catch(() => ({}));

    const existingRow = await prismaOrFallback(
      () => prisma.contactInquiry.findUnique({ where: { id } }),
      () => sbFindContactInquiryById(id)
    );

    if (!existingRow) {
      return NextResponse.json(
        { success: false, message: "Inspection enquiry not found" },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const parsed = parseInspectionEnquiryRecord(existingRow);
    const requestedStatus =
      typeof body?.status === "string"
        ? normalizeInspectionEnquiryStatus(body.status)
        : parsed.status;
    const assignedInspectorId =
      typeof body?.assignedInspectorId === "string"
        ? body.assignedInspectorId.trim()
        : "";
    const createInspection = Boolean(body?.createInspection || assignedInspectorId);

    let nextInspectorId = parsed.assignedInspectorId;
    let nextInspectorName = parsed.assignedInspectorName;
    let linkedInspectionId = parsed.convertedInspectionId;
    let linkedInspectionNumber = parsed.convertedInspectionNumber;
    let finalEnquiryStatus = requestedStatus;
    let createdOrUpdatedInspection: any = null;

    if (assignedInspectorId) {
      const targetInspector = await findStaffUserById(assignedInspectorId);
      if (!targetInspector || !targetInspector.isActive) {
        return NextResponse.json(
          { success: false, message: "Selected inspector not found or inactive." },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }
      nextInspectorId = targetInspector.id;
      nextInspectorName = targetInspector.name || targetInspector.email;

      if (linkedInspectionId) {
        const res = await transitionInspectionStatus({
          id: linkedInspectionId,
          actor: user!,
          action: "assign",
          assignedInspectorId: nextInspectorId,
        });
        if (!("error" in res)) {
          createdOrUpdatedInspection = res.inspection;
        }
      } else if (createInspection) {
        const created = await createNotStartedInspection({
          actor: user!,
          poNumber: parsed.poNumber,
          poQuantity: parseInt(parsed.orderQuantity, 10) || 0,
          factoryName: parsed.factoryName,
          buyerBrand: parsed.companyName || parsed.name,
          productDescription: parsed.productType || parsed.inspectionType,
          inspectionDate:
            parsed.preferredDate || new Date().toISOString().split("T")[0],
          assignedInspectorId: nextInspectorId,
          assignedInspectorName: nextInspectorName,
          comments: parsed.notes,
          shipmentDetails: {
            factoryLocation: parsed.factoryLocation,
            inspectionType: parsed.inspectionType,
          },
          enquiryId: existingRow.id,
        });
        if (!("error" in created)) {
          createdOrUpdatedInspection = created.inspection;
          linkedInspectionId = created.inspection.id;
          linkedInspectionNumber = created.inspection.inspectionNumber;
        }
      }

      if (finalEnquiryStatus === "NEW" || finalEnquiryStatus === "UNDER REVIEW") {
        finalEnquiryStatus = "ASSIGNED";
      }
    }

    const updatedMessage = serializeContactMessageWithMeta(parsed.notes, {
      companyName: parsed.companyName,
      factoryName: parsed.factoryName,
      factoryLocation: parsed.factoryLocation,
      inspectionType: parsed.inspectionType,
      productType: parsed.productType,
      poNumber: parsed.poNumber,
      orderQuantity: parsed.orderQuantity,
      preferredDate: parsed.preferredDate,
      assignedInspectorId: nextInspectorId,
      assignedInspectorName: nextInspectorName,
      convertedInspectionId: linkedInspectionId,
      convertedInspectionNumber: linkedInspectionNumber,
      notes: parsed.notes,
    });

    const patchData = {
      status: finalEnquiryStatus,
      message: updatedMessage,
      assignedInspectorId: nextInspectorId,
      assignedInspectorName: nextInspectorName,
      convertedInspectionId: linkedInspectionId,
      convertedInspectionNumber: linkedInspectionNumber,
    };

    const updatedRow = await prismaOrFallback(
      () =>
        prisma.contactInquiry.update({
          where: { id },
          data: patchData,
        }),
      () => sbUpdateContactInquiry(id, patchData)
    );

    return NextResponse.json(
      {
        success: true,
        enquiry: parseInspectionEnquiryRecord(updatedRow || { ...existingRow, ...patchData }),
        inspection: createdOrUpdatedInspection,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    console.error("[INSPECTION ENQUIRY PATCH ERROR]", err);
    return NextResponse.json(
      { success: false, message: err?.message || "Failed to update inspection enquiry" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
