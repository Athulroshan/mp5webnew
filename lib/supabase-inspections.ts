import crypto from "crypto";
import { normalizeInspectionStatus } from "@/lib/inspection-workflow";

function getSupabaseConfig() {
  const supabaseUrl = (
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");
  // Always prefer server-side service role key so RLS-protected tables remain locked to anon callers
  const serviceKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ""
  ).trim();
  return { supabaseUrl, serviceKey };
}

function getHeaders(): Record<string, string> {
  const { serviceKey } = getSupabaseConfig();
  return {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    "Content-Type": "application/json",
  };
}

export function sbGenerateId(): string {
  return "c" + crypto.randomBytes(12).toString("hex");
}

const OPTIONAL_INSPECTION_COLUMNS = [
  "created_by_id",
  "created_by_name",
  "assigned_inspector_id",
  "assigned_inspector_name",
  "started_at",
  "started_by_id",
  "started_by_name",
  "on_hold_at",
  "hold_reason",
  "resumed_at",
  "completed_at",
  "completed_by_name",
  "enquiry_id",
];

const OPTIONAL_AUDIT_COLUMNS = [
  "performed_by_id",
  "previous_status",
  "new_status",
];

const OPTIONAL_CONTACT_COLUMNS = [
  "enquiry_category",
  "company_name",
  "factory_name",
  "factory_location",
  "inspection_type",
  "po_number",
  "order_quantity",
  "preferred_date",
  "assigned_inspector_id",
  "assigned_inspector_name",
  "converted_inspection_id",
  "converted_inspection_number",
];

function stripColumns(obj: Record<string, any>, cols: string[]): Record<string, any> {
  const copy = { ...obj };
  for (const col of cols) delete copy[col];
  return copy;
}

export async function sbFindUserById(id: string) {
  const { supabaseUrl } = getSupabaseConfig();
  if (!supabaseUrl) return null;
  const res = await fetch(
    `${supabaseUrl}/rest/v1/User?id=eq.${encodeURIComponent(id)}&select=id,name,email,role,isActive,token_version,must_change_password&limit=1`,
    { headers: getHeaders(), cache: "no-store" }
  );
  if (!res.ok) return null;
  const rows = await res.json();
  const u = rows?.[0];
  if (!u) return null;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    isActive: u.isActive,
    tokenVersion: Number(u.token_version ?? 1),
    mustChangePassword: Boolean(u.must_change_password),
  };
}

export async function sbFindUserByEmail(email: string) {
  const { supabaseUrl } = getSupabaseConfig();
  if (!supabaseUrl) return null;
  const res = await fetch(
    `${supabaseUrl}/rest/v1/User?email=ilike.${encodeURIComponent(email.trim())}&select=id,name,email,password,role,isActive,supabase_uid,token_version,must_change_password&limit=1`,
    { headers: getHeaders(), cache: "no-store" }
  );
  if (!res.ok) return null;
  const rows = await res.json();
  const u = rows?.[0];
  if (!u) return null;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    password: u.password,
    role: u.role,
    isActive: u.isActive,
    supabaseUid: u.supabase_uid || null,
    tokenVersion: Number(u.token_version ?? 1),
    mustChangePassword: Boolean(u.must_change_password),
  };
}

export async function sbListInspectors(): Promise<
  Array<{ id: string; name: string; email: string; role: string; isActive: boolean }>
> {
  const { supabaseUrl } = getSupabaseConfig();
  if (!supabaseUrl) return [];
  const res = await fetch(
    `${supabaseUrl}/rest/v1/User?role=in.(inspector,qa)&isActive=eq.true&select=id,name,email,role,isActive&order=name.asc`,
    { headers: getHeaders(), cache: "no-store" }
  );
  if (!res.ok) return [];
  return res.json();
}

export async function sbListUsersBasic(): Promise<
  Array<{ id: string; name: string; email: string; role: string }>
> {
  const { supabaseUrl } = getSupabaseConfig();
  if (!supabaseUrl) return [];
  const res = await fetch(
    `${supabaseUrl}/rest/v1/User?select=id,name,email,role`,
    { headers: getHeaders(), cache: "no-store" }
  );
  if (!res.ok) return [];
  return res.json();
}

export async function sbFindInspectionById(id: string): Promise<any | null> {
  const { supabaseUrl } = getSupabaseConfig();
  if (!supabaseUrl) return null;
  const res = await fetch(
    `${supabaseUrl}/rest/v1/Inspection?id=eq.${encodeURIComponent(id)}&limit=1`,
    { headers: getHeaders(), cache: "no-store" }
  );
  if (!res.ok) return null;
  const data = await res.json();
  if (!data || data.length === 0) return null;
  const inspection = data[0];

  const [measRes, defRes, phoRes, verRes, auditRes] = await Promise.all([
    fetch(`${supabaseUrl}/rest/v1/InspectionMeasurement?inspectionId=eq.${encodeURIComponent(id)}`, {
      headers: getHeaders(),
      cache: "no-store",
    }),
    fetch(`${supabaseUrl}/rest/v1/InspectionDefect?inspectionId=eq.${encodeURIComponent(id)}`, {
      headers: getHeaders(),
      cache: "no-store",
    }),
    fetch(`${supabaseUrl}/rest/v1/InspectionPhoto?inspectionId=eq.${encodeURIComponent(id)}`, {
      headers: getHeaders(),
      cache: "no-store",
    }),
    fetch(
      `${supabaseUrl}/rest/v1/InspectionVersion?inspectionId=eq.${encodeURIComponent(id)}&order=versionNumber.desc`,
      { headers: getHeaders(), cache: "no-store" }
    ),
    fetch(
      `${supabaseUrl}/rest/v1/InspectionAuditLog?inspectionId=eq.${encodeURIComponent(id)}&order=timestamp.desc`,
      { headers: getHeaders(), cache: "no-store" }
    ),
  ]);

  inspection.measurements = measRes.ok ? await measRes.json() : [];
  inspection.defects = defRes.ok ? await defRes.json() : [];
  inspection.photos = phoRes.ok ? await phoRes.json() : [];
  inspection.versions = verRes.ok ? await verRes.json() : [];
  inspection.auditLogs = auditRes.ok ? await auditRes.json() : [];

  return inspection;
}

export async function sbFindInspectionByNumber(inspectionNumber: string): Promise<any | null> {
  const { supabaseUrl } = getSupabaseConfig();
  if (!supabaseUrl) return null;
  const res = await fetch(
    `${supabaseUrl}/rest/v1/Inspection?inspectionNumber=eq.${encodeURIComponent(inspectionNumber)}&limit=1`,
    { headers: getHeaders(), cache: "no-store" }
  );
  if (!res.ok) return null;
  const data = await res.json();
  return data && data.length > 0 ? data[0] : null;
}

export async function sbListInspections(
  _userId?: string,
  _status?: string
): Promise<any[]> {
  const { supabaseUrl } = getSupabaseConfig();
  if (!supabaseUrl) return [];
  const res = await fetch(
    `${supabaseUrl}/rest/v1/Inspection?select=*&order=updatedAt.desc`,
    { headers: getHeaders(), cache: "no-store" }
  );
  if (!res.ok) return [];
  const rows: any[] = await res.json();

  // Fetch audit logs cleanly in a single query to enrich every row
  const auditRes = await fetch(
    `${supabaseUrl}/rest/v1/InspectionAuditLog?select=*&order=timestamp.desc&limit=500`,
    { headers: getHeaders(), cache: "no-store" }
  ).catch(() => null);
  const allLogs: any[] = auditRes && auditRes.ok ? await auditRes.json() : [];
  const logsByInspection = new Map<string, any[]>();
  for (const log of allLogs) {
    const arr = logsByInspection.get(log.inspectionId) || [];
    arr.push(log);
    logsByInspection.set(log.inspectionId, arr);
  }

  const verRes = await fetch(
    `${supabaseUrl}/rest/v1/InspectionVersion?select=id,inspectionId,versionNumber,excelFilePath,changeReason,createdByName,createdAt&order=versionNumber.desc&limit=500`,
    { headers: getHeaders(), cache: "no-store" }
  ).catch(() => null);
  const allVers: any[] = verRes && verRes.ok ? await verRes.json() : [];
  const versByInspection = new Map<string, any[]>();
  for (const ver of allVers) {
    const arr = versByInspection.get(ver.inspectionId) || [];
    arr.push(ver);
    versByInspection.set(ver.inspectionId, arr);
  }

  return rows.map((r) => ({
    ...r,
    auditLogs: logsByInspection.get(r.id) || [],
    versions: versByInspection.get(r.id) || [],
  }));
}

export async function sbCreateInspection(data: any): Promise<any> {
  const { supabaseUrl } = getSupabaseConfig();
  const id = data.id || sbGenerateId();
  const now = new Date().toISOString();

  const fullPayload: Record<string, any> = {
    id,
    userId: data.userId || "",
    created_by_id: data.createdById || data.userId || "",
    created_by_name: data.createdByName || data.inspectorName || "",
    assigned_inspector_id: data.assignedInspectorId || "",
    assigned_inspector_name: data.assignedInspectorName || "",
    inspectionNumber: data.inspectionNumber,
    poNumber: data.poNumber ?? "",
    poQuantity: Number(data.poQuantity) || 0,
    inspectionQuantity: Number(data.inspectionQuantity) || 0,
    factoryName: data.factoryName ?? "",
    agentName: data.agentName ?? "",
    season: data.season ?? "",
    buyerBrand: data.buyerBrand ?? "",
    styleNumber: data.styleNumber ?? "",
    productDescription: data.productDescription ?? "",
    inspectionDate: data.inspectionDate || now.split("T")[0],
    inspectorName: data.inspectorName ?? "",
    visualAuditResult: data.visualAuditResult ?? "PASS",
    packingAuditResult: data.packingAuditResult ?? "PASS",
    overallResult: data.overallResult ?? "PASS",
    comments: data.comments ?? "",
    itemsToCheck:
      typeof data.itemsToCheck === "string"
        ? data.itemsToCheck
        : JSON.stringify(data.itemsToCheck || []),
    shipmentDetails:
      typeof data.shipmentDetails === "string"
        ? data.shipmentDetails
        : JSON.stringify(data.shipmentDetails || {}),
    cartonDetails:
      typeof data.cartonDetails === "string"
        ? data.cartonDetails
        : JSON.stringify(data.cartonDetails || []),
    capDetails:
      typeof data.capDetails === "string"
        ? data.capDetails
        : JSON.stringify(data.capDetails || []),
    status: normalizeInspectionStatus(data.status),
    currentVersion: data.currentVersion || 1,
    started_at: data.startedAt || null,
    started_by_id: data.startedById || "",
    started_by_name: data.startedByName || "",
    on_hold_at: data.onHoldAt || null,
    hold_reason: data.holdReason || "",
    resumed_at: data.resumedAt || null,
    completed_at: data.completedAt || null,
    completed_by_name: data.completedByName || "",
    enquiry_id: data.enquiryId || "",
    finalizedAt: data.finalizedAt || null,
    finalizedBy: data.finalizedBy || "",
    excelFilePath: data.excelFilePath || "",
    driveUrl: data.driveUrl || "",
    updatedAt: now,
  };

  let res = await fetch(`${supabaseUrl}/rest/v1/Inspection`, {
    method: "POST",
    headers: { ...getHeaders(), Prefer: "return=representation" },
    cache: "no-store",
    body: JSON.stringify(fullPayload),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    if (err.code === "23505") {
      const pError: any = new Error("Unique constraint failed on the fields: (`inspectionNumber`)");
      pError.code = "P2002";
      throw pError;
    }
    // Retry without new optional columns if DB migration hasn't been executed yet
    if (err.code === "PGRST204" || (err.message || "").includes("column")) {
      const fallbackPayload = stripColumns(fullPayload, OPTIONAL_INSPECTION_COLUMNS);
      res = await fetch(`${supabaseUrl}/rest/v1/Inspection`, {
        method: "POST",
        headers: { ...getHeaders(), Prefer: "return=representation" },
        cache: "no-store",
        body: JSON.stringify(fallbackPayload),
      });
      if (!res.ok) {
        const err2 = await res.json().catch(() => ({}));
        throw new Error(err2.message || `Failed to create inspection (HTTP ${res.status})`);
      }
    } else {
      throw new Error(err.message || `Failed to create inspection (HTTP ${res.status})`);
    }
  }

  const createdRows = await res.json();
  const record = createdRows[0];
  record.measurements = [];
  record.defects = [];
  record.photos = [];
  record.versions = [];
  record.auditLogs = [];
  return record;
}

export async function sbUpdateInspection(id: string, data: any): Promise<any> {
  const { supabaseUrl } = getSupabaseConfig();
  const now = new Date().toISOString();

  const {
    measurements,
    defects,
    photos,
    versions,
    auditLogs,
    workflow,
    ...rest
  } = data;

  const map: Record<string, string> = {
    createdById: "created_by_id",
    createdByName: "created_by_name",
    assignedInspectorId: "assigned_inspector_id",
    assignedInspectorName: "assigned_inspector_name",
    startedAt: "started_at",
    startedById: "started_by_id",
    startedByName: "started_by_name",
    onHoldAt: "on_hold_at",
    holdReason: "hold_reason",
    resumedAt: "resumed_at",
    completedAt: "completed_at",
    completedByName: "completed_by_name",
    enquiryId: "enquiry_id",
  };

  const cleanData: Record<string, any> = { updatedAt: now };
  for (const [k, v] of Object.entries(rest)) {
    if (v === undefined) continue;
    cleanData[map[k] || k] = v;
  }

  let res = await fetch(
    `${supabaseUrl}/rest/v1/Inspection?id=eq.${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: { ...getHeaders(), Prefer: "return=representation" },
      cache: "no-store",
      body: JSON.stringify(cleanData),
    }
  );

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    if (err.code === "PGRST204" || (err.message || "").includes("column")) {
      const fallback = stripColumns(cleanData, OPTIONAL_INSPECTION_COLUMNS);
      res = await fetch(
        `${supabaseUrl}/rest/v1/Inspection?id=eq.${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          headers: { ...getHeaders(), Prefer: "return=representation" },
          cache: "no-store",
          body: JSON.stringify(fallback),
        }
      );
      if (!res.ok) {
        const err2 = await res.json().catch(() => ({}));
        throw new Error(err2.message || `Failed to update inspection (HTTP ${res.status})`);
      }
    } else {
      throw new Error(err.message || `Failed to update inspection (HTTP ${res.status})`);
    }
  }

  const updatedRows = await res.json();
  return updatedRows[0] || null;
}

export async function sbCreateAuditLog(entry: {
  inspectionId: string;
  versionNumber?: number;
  action: string;
  performedById?: string;
  performedByName?: string;
  previousStatus?: string;
  newStatus?: string;
  details?: string;
}) {
  const { supabaseUrl } = getSupabaseConfig();
  if (!supabaseUrl) return null;

  const fullPayload: Record<string, any> = {
    id: sbGenerateId(),
    inspectionId: entry.inspectionId,
    versionNumber: entry.versionNumber || 1,
    action: entry.action,
    performed_by_id: entry.performedById || "",
    performedByName: entry.performedByName || "QA Auditor",
    previous_status: entry.previousStatus || "",
    new_status: entry.newStatus || "",
    details: entry.details || "",
    timestamp: new Date().toISOString(),
  };

  let res = await fetch(`${supabaseUrl}/rest/v1/InspectionAuditLog`, {
    method: "POST",
    headers: { ...getHeaders(), Prefer: "return=representation" },
    cache: "no-store",
    body: JSON.stringify(fullPayload),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    if (err.code === "PGRST204" || (err.message || "").includes("column")) {
      const fallback = stripColumns(fullPayload, OPTIONAL_AUDIT_COLUMNS);
      res = await fetch(`${supabaseUrl}/rest/v1/InspectionAuditLog`, {
        method: "POST",
        headers: { ...getHeaders(), Prefer: "return=representation" },
        cache: "no-store",
        body: JSON.stringify(fallback),
      });
    }
  }

  if (!res.ok) return null;
  const rows = await res.json();
  return rows?.[0] || null;
}

export async function sbCreateVersionSnapshot(entry: {
  inspectionId: string;
  versionNumber: number;
  excelFilePath?: string;
  changeReason?: string;
  createdByName?: string;
  inspectionPayload: string;
}) {
  const { supabaseUrl } = getSupabaseConfig();
  if (!supabaseUrl) return null;
  const res = await fetch(`${supabaseUrl}/rest/v1/InspectionVersion`, {
    method: "POST",
    headers: { ...getHeaders(), Prefer: "return=representation" },
    cache: "no-store",
    body: JSON.stringify({
      id: sbGenerateId(),
      inspectionId: entry.inspectionId,
      versionNumber: entry.versionNumber,
      excelFilePath: entry.excelFilePath || "",
      changeReason: entry.changeReason || "",
      createdByName: entry.createdByName || "QA Auditor",
      inspectionPayload: entry.inspectionPayload,
      createdAt: new Date().toISOString(),
    }),
  });
  if (!res.ok) return null;
  const rows = await res.json();
  return rows?.[0] || null;
}

export async function sbListInspectionEnquiries(): Promise<any[]> {
  const { supabaseUrl } = getSupabaseConfig();
  if (!supabaseUrl) return [];
  const res = await fetch(
    `${supabaseUrl}/rest/v1/ContactInquiry?select=*&order=createdAt.desc&limit=200`,
    { headers: getHeaders(), cache: "no-store" }
  );
  if (!res.ok) return [];
  return res.json();
}

export async function sbFindContactInquiryById(id: string): Promise<any | null> {
  const { supabaseUrl } = getSupabaseConfig();
  if (!supabaseUrl) return null;
  const res = await fetch(
    `${supabaseUrl}/rest/v1/ContactInquiry?id=eq.${encodeURIComponent(id)}&limit=1`,
    { headers: getHeaders(), cache: "no-store" }
  );
  if (!res.ok) return null;
  const rows = await res.json();
  return rows?.[0] || null;
}

export async function sbCreateContactInquiry(data: Record<string, any>): Promise<any> {
  const { supabaseUrl } = getSupabaseConfig();
  const payload: Record<string, any> = {
    id: data.id || sbGenerateId(),
    name: data.name,
    email: data.email,
    phone: data.phone || "",
    message: data.message,
    service: data.service || "Inspection Enquiry",
    status: data.status || "NEW",
    enquiry_category: data.enquiryCategory || "inspection",
    company_name: data.companyName || "",
    factory_name: data.factoryName || "",
    factory_location: data.factoryLocation || "",
    inspection_type: data.inspectionType || "",
    po_number: data.poNumber || "",
    order_quantity: data.orderQuantity || "",
    preferred_date: data.preferredDate || "",
    assigned_inspector_id: data.assignedInspectorId || "",
    assigned_inspector_name: data.assignedInspectorName || "",
    converted_inspection_id: data.convertedInspectionId || "",
    converted_inspection_number: data.convertedInspectionNumber || "",
    createdAt: new Date().toISOString(),
  };

  let res = await fetch(`${supabaseUrl}/rest/v1/ContactInquiry`, {
    method: "POST",
    headers: { ...getHeaders(), Prefer: "return=representation" },
    cache: "no-store",
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    if (err.code === "PGRST204" || (err.message || "").includes("column")) {
      const fallback = stripColumns(payload, OPTIONAL_CONTACT_COLUMNS);
      res = await fetch(`${supabaseUrl}/rest/v1/ContactInquiry`, {
        method: "POST",
        headers: { ...getHeaders(), Prefer: "return=representation" },
        cache: "no-store",
        body: JSON.stringify(fallback),
      });
    }
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `Failed to create inspection enquiry (HTTP ${res.status})`);
  }
  const rows = await res.json();
  return rows?.[0] || null;
}

export async function sbUpdateContactInquiry(
  id: string,
  data: Record<string, any>
): Promise<any | null> {
  const { supabaseUrl } = getSupabaseConfig();
  const map: Record<string, string> = {
    enquiryCategory: "enquiry_category",
    companyName: "company_name",
    factoryName: "factory_name",
    factoryLocation: "factory_location",
    inspectionType: "inspection_type",
    poNumber: "po_number",
    orderQuantity: "order_quantity",
    preferredDate: "preferred_date",
    assignedInspectorId: "assigned_inspector_id",
    assignedInspectorName: "assigned_inspector_name",
    convertedInspectionId: "converted_inspection_id",
    convertedInspectionNumber: "converted_inspection_number",
  };
  const body: Record<string, any> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v === undefined) continue;
    body[map[k] || k] = v;
  }

  let res = await fetch(
    `${supabaseUrl}/rest/v1/ContactInquiry?id=eq.${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: { ...getHeaders(), Prefer: "return=representation" },
      cache: "no-store",
      body: JSON.stringify(body),
    }
  );

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    if (err.code === "PGRST204" || (err.message || "").includes("column")) {
      const fallback = stripColumns(body, OPTIONAL_CONTACT_COLUMNS);
      res = await fetch(
        `${supabaseUrl}/rest/v1/ContactInquiry?id=eq.${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          headers: { ...getHeaders(), Prefer: "return=representation" },
          cache: "no-store",
          body: JSON.stringify(fallback),
        }
      );
    }
  }

  if (!res.ok) return null;
  const rows = await res.json();
  return rows?.[0] || null;
}
