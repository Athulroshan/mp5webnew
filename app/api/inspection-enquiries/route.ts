import { NextRequest, NextResponse } from "next/server";
import { prisma, prismaOrFallback } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import {
  findStaffInspectors,
  loadScopedInspections,
  NO_STORE_HEADERS,
} from "@/lib/inspection-service";
import {
  normalizeInspectionStatus,
  parseInspectionEnquiryRecord,
  serializeContactMessageWithMeta,
} from "@/lib/inspection-workflow";
import {
  sbCreateContactInquiry,
  sbGenerateId,
  sbListInspectionEnquiries,
} from "@/lib/supabase-inspections";

export const dynamic = "force-dynamic";

function isInspectionEnquiryRow(row: any): boolean {
  const cat = String(row?.enquiryCategory ?? row?.enquiry_category ?? "").toLowerCase();
  const svc = String(row?.service ?? "").toLowerCase();
  const msg = String(row?.message ?? "");
  // Only show dedicated factory inspection enquiries, excluding legacy general-contact spam rows
  return (
    cat === "inspection" ||
    svc.startsWith("inspection enquiry") ||
    msg.includes("[INSPECTION_META]")
  );
}

/**
 * POST /api/inspection-enquiries
 * Public endpoint (no login required) for customers requesting factory/garment quality inspections.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // Optional honeypot anti-spam field
    if (body?.website || body?.honeypot) {
      return NextResponse.json({ success: true, enquiryRef: "INQ-OK" });
    }

    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const email = typeof body?.email === "string" ? body.email.trim() : "";
    const phone = typeof body?.phone === "string" ? body.phone.trim() : "";
    const companyName = typeof body?.companyName === "string" ? body.companyName.trim() : "";
    const factoryName = typeof body?.factoryName === "string" ? body.factoryName.trim() : "";
    const factoryLocation =
      typeof body?.factoryLocation === "string" ? body.factoryLocation.trim() : "";
    const inspectionType =
      typeof body?.inspectionType === "string" ? body.inspectionType.trim() : "Pre-Shipment Inspection (AQL 2.5)";
    const productType =
      typeof body?.productType === "string" ? body.productType.trim() : "";
    const poNumber = typeof body?.poNumber === "string" ? body.poNumber.trim() : "";
    const orderQuantity =
      typeof body?.orderQuantity === "string" ? body.orderQuantity.trim() : "";
    const preferredDate =
      typeof body?.preferredDate === "string" ? body.preferredDate.trim() : "";
    const notes = typeof body?.notes === "string" ? body.notes.trim() : "";

    if (!name) {
      return NextResponse.json(
        { success: false, message: "Full Name is required." },
        { status: 400 }
      );
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { success: false, message: "A valid email address is required." },
        { status: 400 }
      );
    }
    if (!phone) {
      return NextResponse.json(
        { success: false, message: "Phone / WhatsApp number is required." },
        { status: 400 }
      );
    }
    if (!factoryName && !companyName) {
      return NextResponse.json(
        { success: false, message: "Company / Brand or Factory Name is required." },
        { status: 400 }
      );
    }
    if (!notes) {
      return NextResponse.json(
        { success: false, message: "Inspection requirements / message is required." },
        { status: 400 }
      );
    }

    const encodedMessage = serializeContactMessageWithMeta(notes, {
      companyName,
      factoryName,
      factoryLocation,
      inspectionType,
      productType,
      poNumber,
      orderQuantity,
      preferredDate,
      assignedInspectorId: "",
      assignedInspectorName: "",
      convertedInspectionId: "",
      convertedInspectionNumber: "",
      notes,
    });

    const recordId = sbGenerateId();
    const saved = await prismaOrFallback(
      () =>
        prisma.contactInquiry.create({
          data: {
            id: recordId,
            name,
            email,
            phone,
            message: encodedMessage,
            service: `Inspection Enquiry — ${inspectionType}`,
            status: "NEW",
            enquiryCategory: "inspection",
            companyName,
            factoryName,
            factoryLocation,
            inspectionType,
            poNumber,
            orderQuantity,
            preferredDate,
          },
        }),
      () =>
        sbCreateContactInquiry({
          id: recordId,
          name,
          email,
          phone,
          message: encodedMessage,
          service: `Inspection Enquiry — ${inspectionType}`,
          status: "NEW",
          enquiryCategory: "inspection",
          companyName,
          factoryName,
          factoryLocation,
          inspectionType,
          poNumber,
          orderQuantity,
          preferredDate,
        })
    );

    const parsed = parseInspectionEnquiryRecord(saved);
    return NextResponse.json(
      {
        success: true,
        enquiry: parsed,
        enquiryRef: parsed.enquiryRef,
        message: "Your inspection enquiry has been submitted successfully.",
      },
      { status: 201 }
    );
  } catch (err: any) {
    console.error("[INSPECTION ENQUIRY POST ERROR]", err);
    return NextResponse.json(
      { success: false, message: err?.message || "Failed to submit inspection enquiry" },
      { status: 500 }
    );
  }
}

/**
 * GET /api/inspection-enquiries
 * Strictly ADMIN / SUPERADMIN only: lists incoming inspection enquiries separate from inspection reports,
 * enriched with linked inspection status + active Inspectors list.
 */
export async function GET(req: NextRequest) {
  const { user, error } = await requireAdmin(req);
  if (error) return error;

  try {
    const rawRows = await prismaOrFallback(
      () =>
        prisma.contactInquiry.findMany({
          orderBy: { createdAt: "desc" },
          take: 250,
        }),
      () => sbListInspectionEnquiries()
    );

    const [inspectors, scopedInspections] = await Promise.all([
      findStaffInspectors(),
      loadScopedInspections({ actor: user! }),
    ]);

    const inspectionById = new Map<string, any>();
    for (const insp of scopedInspections.inspections) {
      inspectionById.set(insp.id, insp);
    }

    const enquiries = rawRows
      .filter(isInspectionEnquiryRow)
      .map((row) => {
        const parsed = parseInspectionEnquiryRecord(row);
        const linked = parsed.convertedInspectionId
          ? inspectionById.get(parsed.convertedInspectionId)
          : null;
        return {
          ...parsed,
          convertedInspectionStatus: linked
            ? normalizeInspectionStatus(linked.status)
            : null,
        };
      });

    return NextResponse.json(
      {
        success: true,
        enquiries,
        inspectors,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    console.error("[INSPECTION ENQUIRIES GET ERROR]", err);
    return NextResponse.json(
      { success: false, message: err?.message || "Failed to load inspection enquiries" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
