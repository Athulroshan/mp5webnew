import { isAdminRole } from "@/lib/roles";

export const INSPECTION_STATUSES = [
  "NOT STARTED",
  "IN PROGRESS",
  "ON HOLD",
  "COMPLETED",
] as const;

export type InspectionWorkflowStatus = (typeof INSPECTION_STATUSES)[number];

export const INSPECTION_ENQUIRY_STATUSES = [
  "NEW",
  "UNDER REVIEW",
  "ASSIGNED",
  "COMPLETED",
  "CLOSED",
] as const;

export type InspectionEnquiryStatus = (typeof INSPECTION_ENQUIRY_STATUSES)[number];

export interface InspectionWorkflowMeta {
  createdById: string;
  createdByName: string;
  createdByEmail?: string;
  createdByRole?: string;
  assignedInspectorId: string;
  assignedInspectorName: string;
  startedAt: string | null;
  startedById: string;
  startedByName: string;
  onHoldAt: string | null;
  holdReason: string;
  resumedAt: string | null;
  completedAt: string | null;
  completedByName: string;
  reopenedAt: string | null;
  enquiryId: string;
}

export interface InspectionEnquiryMeta {
  kind: "inspection_enquiry";
  companyName: string;
  factoryName: string;
  factoryLocation: string;
  inspectionType: string;
  productType: string;
  poNumber: string;
  orderQuantity: string;
  preferredDate: string;
  assignedInspectorId: string;
  assignedInspectorName: string;
  convertedInspectionId: string;
  convertedInspectionNumber: string;
  notes: string;
}

const META_OPEN_TAG = "[INSPECTION_META]";
const META_CLOSE_TAG = "[/INSPECTION_META]";

export function normalizeInspectionStatus(status?: string | null): InspectionWorkflowStatus {
  const raw = (status || "").trim().toUpperCase();
  if (raw === "NOT STARTED" || raw === "NOT_STARTED") return "NOT STARTED";
  if (raw === "ON HOLD" || raw === "ON_HOLD") return "ON HOLD";
  if (raw === "COMPLETED" || raw === "FINALIZED") return "COMPLETED";
  if (raw === "IN PROGRESS" || raw === "IN_PROGRESS" || raw === "DRAFT" || raw === "READY_FOR_REVIEW" || raw === "REVISED") {
    return "IN PROGRESS";
  }
  return "NOT STARTED";
}

export function normalizeInspectionEnquiryStatus(status?: string | null): InspectionEnquiryStatus {
  const raw = (status || "").trim().toUpperCase();
  if (raw === "UNDER REVIEW" || raw === "UNDER_REVIEW" || raw === "READ") return "UNDER REVIEW";
  if (raw === "ASSIGNED" || raw === "REPLIED") return "ASSIGNED";
  if (raw === "COMPLETED") return "COMPLETED";
  if (raw === "CLOSED") return "CLOSED";
  return "NEW";
}

export function parseJsonSafe<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined) return fallback;
  if (typeof value !== "string") return value as T;
  if (!value.trim()) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function firstNonEmpty(...values: unknown[]): string {
  for (const v of values) {
    if (typeof v === "string" && v.trim()) {
      return v.trim();
    }
  }
  return "";
}

function toIsoOrNull(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Date) return isNaN(val.getTime()) ? null : val.toISOString();
  if (typeof val === "string" && val.trim()) {
    const d = new Date(val);
    return isNaN(d.getTime()) ? null : d.toISOString();
  }
  return null;
}

export function extractWorkflowMeta(inspection: any): InspectionWorkflowMeta {
  const shipmentDetails = parseJsonSafe<Record<string, any>>(inspection?.shipmentDetails, {});
  const wf = (shipmentDetails?.workflow || {}) as Record<string, any>;

  const status = normalizeInspectionStatus(inspection?.status);

  const startedAt =
    toIsoOrNull(inspection?.startedAt ?? inspection?.started_at) ||
    toIsoOrNull(wf.startedAt) ||
    (status === "IN PROGRESS" || status === "COMPLETED"
      ? toIsoOrNull(inspection?.createdAt)
      : null);

  const completedAt =
    toIsoOrNull(inspection?.completedAt ?? inspection?.completed_at) ||
    toIsoOrNull(inspection?.finalizedAt) ||
    toIsoOrNull(wf.completedAt) ||
    (status === "COMPLETED" ? toIsoOrNull(inspection?.updatedAt) : null);

  const logs = Array.isArray(inspection?.auditLogs) ? inspection.auditLogs : [];
  const createdLog = logs.find(
    (l: any) =>
      String(l?.action || "").toUpperCase() === "CREATED" &&
      l?.performedByName &&
      !["QA Auditor", "QA Staff"].includes(String(l.performedByName).trim())
  );

  return {
    createdById: firstNonEmpty(
      inspection?.createdById,
      inspection?.created_by_id,
      wf.createdById,
      createdLog?.performedById,
      createdLog?.performed_by_id,
      inspection?.userId
    ),
    createdByName: firstNonEmpty(
      inspection?.createdByName,
      inspection?.created_by_name,
      wf.createdByName,
      createdLog?.performedByName,
      inspection?.inspectorName
    ),
    createdByEmail: firstNonEmpty(
      inspection?.createdByEmail,
      wf.createdByEmail
    ),
    createdByRole: firstNonEmpty(
      inspection?.createdByRole,
      wf.createdByRole
    ),
    assignedInspectorId: firstNonEmpty(
      inspection?.assignedInspectorId,
      inspection?.assigned_inspector_id,
      wf.assignedInspectorId,
      inspection?.userId
    ),
    assignedInspectorName: firstNonEmpty(
      inspection?.assignedInspectorName,
      inspection?.assigned_inspector_name,
      wf.assignedInspectorName,
      inspection?.inspectorName
    ),
    startedAt,
    startedById: firstNonEmpty(
      inspection?.startedById,
      inspection?.started_by_id,
      wf.startedById
    ),
    startedByName: firstNonEmpty(
      inspection?.startedByName,
      inspection?.started_by_name,
      wf.startedByName,
      inspection?.inspectorName
    ),
    onHoldAt:
      toIsoOrNull(inspection?.onHoldAt ?? inspection?.on_hold_at) ||
      toIsoOrNull(wf.onHoldAt),
    holdReason: firstNonEmpty(
      inspection?.holdReason,
      inspection?.hold_reason,
      wf.holdReason
    ),
    resumedAt:
      toIsoOrNull(inspection?.resumedAt ?? inspection?.resumed_at) ||
      toIsoOrNull(wf.resumedAt),
    completedAt,
    completedByName: firstNonEmpty(
      inspection?.completedByName,
      inspection?.completed_by_name,
      inspection?.finalizedBy,
      wf.completedByName
    ),
    reopenedAt: toIsoOrNull(wf.reopenedAt),
    enquiryId: firstNonEmpty(
      inspection?.enquiryId,
      inspection?.enquiry_id,
      wf.enquiryId
    ),
  };
}

export function mergeShipmentDetailsWithWorkflow(
  existingShipmentDetails: unknown,
  workflowPatch: Partial<InspectionWorkflowMeta>
): string {
  const parsed = parseJsonSafe<Record<string, any>>(existingShipmentDetails, {});
  const prevWf = (parsed.workflow || {}) as Record<string, any>;
  const nextWf = {
    ...prevWf,
    ...workflowPatch,
  };
  return JSON.stringify({
    ...parsed,
    workflow: nextWf,
  });
}

export function enrichInspectionRecord<T extends Record<string, any>>(inspection: T) {
  const workflow = extractWorkflowMeta(inspection);
  const normalizedStatus = normalizeInspectionStatus(inspection?.status);

  return {
    ...inspection,
    status: normalizedStatus,
    createdById: workflow.createdById,
    createdByName: workflow.createdByName,
    createdByEmail: workflow.createdByEmail || "",
    createdByRole: workflow.createdByRole || "",
    assignedInspectorId: workflow.assignedInspectorId,
    assignedInspectorName: workflow.assignedInspectorName,
    startedAt: workflow.startedAt,
    startedById: workflow.startedById,
    startedByName: workflow.startedByName,
    onHoldAt: workflow.onHoldAt,
    holdReason: workflow.holdReason,
    resumedAt: workflow.resumedAt,
    completedAt: workflow.completedAt,
    completedByName: workflow.completedByName,
    reopenedAt: workflow.reopenedAt,
    enquiryId: workflow.enquiryId,
    workflow,
  };
}

export function canAccessInspectionRecord(
  inspection: any,
  user: { id: string; role: string }
): boolean {
  if (isAdminRole(user.role)) return true;
  const wf = extractWorkflowMeta(inspection);
  return (
    Boolean(user.id) &&
    (inspection?.userId === user.id ||
      wf.assignedInspectorId === user.id ||
      wf.createdById === user.id)
  );
}

export function serializeContactMessageWithMeta(
  plainNotes: string,
  meta: Partial<InspectionEnquiryMeta>
): string {
  const cleanNotes = (plainNotes || "").trim();
  const payload = JSON.stringify({ kind: "inspection_enquiry", ...meta });
  return `${cleanNotes}\n\n${META_OPEN_TAG}${payload}${META_CLOSE_TAG}`.trim();
}

export function parseInspectionEnquiryRecord(row: any) {
  const rawMessage = typeof row?.message === "string" ? row.message : "";
  const openIdx = rawMessage.indexOf(META_OPEN_TAG);
  const closeIdx = rawMessage.indexOf(META_CLOSE_TAG);

  let embedded: Partial<InspectionEnquiryMeta> = {};
  let cleanMessage = rawMessage;

  if (openIdx !== -1 && closeIdx > openIdx) {
    const jsonPart = rawMessage.slice(openIdx + META_OPEN_TAG.length, closeIdx);
    embedded = parseJsonSafe<Partial<InspectionEnquiryMeta>>(jsonPart, {});
    cleanMessage = rawMessage.slice(0, openIdx).trim();
  }

  return {
    id: row.id,
    enquiryRef: `INQ-${String(row.id || "").slice(-6).toUpperCase()}`,
    name: row.name || "",
    email: row.email || "",
    phone: row.phone || "",
    service: row.service || "Inspection Enquiry",
    status: normalizeInspectionEnquiryStatus(row.status),
    createdAt: row.createdAt,
    companyName: row.companyName ?? row.company_name ?? embedded.companyName ?? "",
    factoryName: row.factoryName ?? row.factory_name ?? embedded.factoryName ?? "",
    factoryLocation:
      row.factoryLocation ?? row.factory_location ?? embedded.factoryLocation ?? "",
    inspectionType:
      row.inspectionType ??
      row.inspection_type ??
      embedded.inspectionType ??
      row.service ??
      "Quality Inspection",
    productType: embedded.productType || "",
    poNumber: row.poNumber ?? row.po_number ?? embedded.poNumber ?? "",
    orderQuantity:
      row.orderQuantity ?? row.order_quantity ?? embedded.orderQuantity ?? "",
    preferredDate:
      row.preferredDate ?? row.preferred_date ?? embedded.preferredDate ?? "",
    assignedInspectorId:
      row.assignedInspectorId ??
      row.assigned_inspector_id ??
      embedded.assignedInspectorId ??
      "",
    assignedInspectorName:
      row.assignedInspectorName ??
      row.assigned_inspector_name ??
      embedded.assignedInspectorName ??
      "",
    convertedInspectionId:
      row.convertedInspectionId ??
      row.converted_inspection_id ??
      embedded.convertedInspectionId ??
      "",
    convertedInspectionNumber:
      row.convertedInspectionNumber ??
      row.converted_inspection_number ??
      embedded.convertedInspectionNumber ??
      "",
    notes: embedded.notes || cleanMessage,
  };
}
