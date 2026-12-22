import { prisma, prismaOrFallback } from "@/lib/prisma";
import { formatRoleTitle, isAdminRole } from "@/lib/roles";
import {
  canAccessInspectionRecord,
  enrichInspectionRecord,
  extractWorkflowMeta,
  mergeShipmentDetailsWithWorkflow,
  normalizeInspectionStatus,
  parseJsonSafe,
  type InspectionWorkflowStatus,
} from "@/lib/inspection-workflow";
import {
  sbCreateAuditLog,
  sbCreateInspection,
  sbCreateVersionSnapshot,
  sbFindInspectionById,
  sbFindInspectionByNumber,
  sbFindUserById,
  sbGenerateId,
  sbListInspections,
  sbListInspectors,
  sbListUsersBasic,
  sbUpdateInspection,
} from "@/lib/supabase-inspections";

export interface StaffActor {
  id: string;
  name: string;
  email: string;
  role: string;
}

export const NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0, must-revalidate",
};

export async function generateNextInspectionNumber(): Promise<string> {
  const existingNumbers = await prismaOrFallback(
    async () => {
      const existing = await prisma.inspection.findMany({
        select: { inspectionNumber: true },
      });
      return existing.map((item: { inspectionNumber: string }) => item.inspectionNumber);
    },
    async () => {
      const rows = await sbListInspections();
      return rows.map((r: any) => r.inspectionNumber);
    }
  );

  let maxNum = 0;
  for (const numStr of existingNumbers) {
    const match = numStr?.match(/^FI_MPSS_(\d+)$/i);
    if (match) {
      const parsed = parseInt(match[1], 10);
      if (!isNaN(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }

  if (maxNum === 0 && existingNumbers.length > 0) {
    maxNum = existingNumbers.length;
  }

  const nextNum = maxNum + 1;
  return `FI_MPSS_${nextNum.toString().padStart(4, "0")}`;
}

export async function recordInspectionAudit(entry: {
  inspectionId: string;
  versionNumber?: number;
  action: string;
  performedById?: string;
  performedByName?: string;
  previousStatus?: string;
  newStatus?: string;
  details?: string;
}) {
  await prismaOrFallback(
    () =>
      prisma.inspectionAuditLog.create({
        data: {
          inspectionId: entry.inspectionId,
          versionNumber: entry.versionNumber || 1,
          action: entry.action,
          performedById: entry.performedById || "",
          performedByName: entry.performedByName || "QA Staff",
          previousStatus: entry.previousStatus || "",
          newStatus: entry.newStatus || "",
          details: entry.details || "",
        },
      }),
    () => sbCreateAuditLog(entry).catch(() => null)
  );
}

export async function findStaffInspectors() {
  return prismaOrFallback(
    () =>
      prisma.user.findMany({
        where: { role: { in: ["inspector", "qa"] }, isActive: true },
        select: { id: true, name: true, email: true, role: true, isActive: true },
        orderBy: { name: "asc" },
      }),
    () => sbListInspectors()
  );
}

async function loadUsersLookupMap(): Promise<
  Map<string, { id: string; name: string; email: string; role: string }>
> {
  const users = await prismaOrFallback(
    () =>
      prisma.user.findMany({
        select: { id: true, name: true, email: true, role: true },
      }),
    () => sbListUsersBasic()
  ).catch(() => []);

  const map = new Map<string, { id: string; name: string; email: string; role: string }>();
  for (const u of users) {
    if (u?.id) map.set(u.id, u);
  }
  return map;
}

function attachCreatorUserDetails<T extends Record<string, any>>(
  record: T,
  userMap: Map<string, { id: string; name: string; email: string; role: string }>
): T {
  const creatorId = record.createdById || record.userId || "";
  const matched = creatorId ? userMap.get(creatorId) : undefined;
  if (!matched) return record;

  return {
    ...record,
    createdByName: record.createdByName || matched.name || matched.email || "",
    createdByEmail: record.createdByEmail || matched.email || "",
    createdByRole: record.createdByRole || matched.role || "",
  };
}

export async function findStaffUserById(userId: string) {
  if (!userId) return null;
  return prismaOrFallback(
    () =>
      prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, name: true, email: true, role: true, isActive: true },
      }),
    () => sbFindUserById(userId)
  );
}

export async function findInspectionByIdWithFallback(id: string) {
  const raw = await prismaOrFallback(
    () =>
      prisma.inspection.findUnique({
        where: { id },
        include: {
          measurements: true,
          defects: true,
          photos: true,
          versions: { orderBy: { versionNumber: "desc" } },
          auditLogs: { orderBy: { timestamp: "desc" } },
        },
      }),
    () => sbFindInspectionById(id)
  );
  if (!raw) return null;
  const enriched = enrichInspectionRecord(raw);
  if (enriched.createdById && (!enriched.createdByRole || !enriched.createdByName)) {
    const userMap = await loadUsersLookupMap();
    return attachCreatorUserDetails(enriched, userMap);
  }
  return enriched;
}

export async function checkInspectionNumberConflict(
  candidate: string,
  excludeId?: string
): Promise<boolean> {
  return prismaOrFallback(
    async () => {
      const conflict = await prisma.inspection.findFirst({
        where: excludeId
          ? { inspectionNumber: candidate, NOT: { id: excludeId } }
          : { inspectionNumber: candidate },
        select: { id: true },
      });
      return Boolean(conflict);
    },
    async () => {
      const conflict = await sbFindInspectionByNumber(candidate);
      if (!conflict) return false;
      return excludeId ? conflict.id !== excludeId : true;
    }
  );
}

export async function loadScopedInspections(params: {
  actor: StaffActor;
  statusFilter?: string;
  inspectorIdFilter?: string;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
}) {
  const { actor, statusFilter, inspectorIdFilter, search, dateFrom, dateTo } = params;

  const [rawRows, userMap] = await Promise.all([
    prismaOrFallback(
      () =>
        prisma.inspection.findMany({
          orderBy: { updatedAt: "desc" },
          include: {
            measurements: true,
            defects: true,
            photos: true,
            versions: { orderBy: { versionNumber: "desc" } },
            auditLogs: { orderBy: { timestamp: "desc" } },
          },
        }),
      () => sbListInspections()
    ),
    loadUsersLookupMap(),
  ]);

  let scoped = rawRows.map((r) =>
    attachCreatorUserDetails(enrichInspectionRecord(r), userMap)
  );

  // Role isolation: Inspectors only see records they own or are assigned to
  if (!isAdminRole(actor.role)) {
    scoped = scoped.filter((r) => canAccessInspectionRecord(r, actor));
  }

  // Compute real summary stats across all role-authorized records BEFORE search/status filter
  const summary = {
    total: scoped.length,
    notStarted: scoped.filter((r) => r.status === "NOT STARTED").length,
    inProgress: scoped.filter((r) => r.status === "IN PROGRESS").length,
    onHold: scoped.filter((r) => r.status === "ON HOLD").length,
    completed: scoped.filter((r) => r.status === "COMPLETED").length,
  };

  let filtered = scoped;

  if (statusFilter && statusFilter !== "all") {
    const wanted = normalizeInspectionStatus(statusFilter);
    filtered = filtered.filter((r) => r.status === wanted);
  }

  if (inspectorIdFilter && inspectorIdFilter !== "all" && isAdminRole(actor.role)) {
    filtered = filtered.filter(
      (r) =>
        r.assignedInspectorId === inspectorIdFilter ||
        r.userId === inspectorIdFilter ||
        r.startedById === inspectorIdFilter
    );
  }

  if (search && search.trim()) {
    const q = search.trim().toLowerCase();
    filtered = filtered.filter(
      (r) =>
        (r.inspectionNumber || "").toLowerCase().includes(q) ||
        (r.poNumber || "").toLowerCase().includes(q) ||
        (r.factoryName || "").toLowerCase().includes(q) ||
        (r.buyerBrand || "").toLowerCase().includes(q) ||
        (r.assignedInspectorName || "").toLowerCase().includes(q) ||
        (r.inspectorName || "").toLowerCase().includes(q) ||
        (r.createdByName || "").toLowerCase().includes(q) ||
        (r.createdByEmail || "").toLowerCase().includes(q) ||
        formatRoleTitle(r.createdByRole).toLowerCase().includes(q)
    );
  }

  if (dateFrom) {
    const fromTime = new Date(`${dateFrom}T00:00:00.000Z`).getTime();
    if (!isNaN(fromTime)) {
      filtered = filtered.filter((r) => {
        const refDate = r.startedAt || r.createdAt;
        return refDate ? new Date(refDate).getTime() >= fromTime : false;
      });
    }
  }

  if (dateTo) {
    const toTime = new Date(`${dateTo}T23:59:59.999Z`).getTime();
    if (!isNaN(toTime)) {
      filtered = filtered.filter((r) => {
        const refDate = r.startedAt || r.createdAt;
        return refDate ? new Date(refDate).getTime() <= toTime : false;
      });
    }
  }

  return { inspections: filtered, summary };
}

export async function createNotStartedInspection(params: {
  actor: StaffActor;
  inspectionNumber?: string;
  poNumber?: string;
  poQuantity?: number;
  inspectionQuantity?: number;
  factoryName?: string;
  buyerBrand?: string;
  styleNumber?: string;
  productDescription?: string;
  inspectionDate?: string;
  inspectorName?: string;
  assignedInspectorId?: string;
  assignedInspectorName?: string;
  comments?: string;
  shipmentDetails?: Record<string, any>;
  enquiryId?: string;
}) {
  const { actor } = params;

  let targetNumber = (params.inspectionNumber || "").trim();
  const isAutoGenerated = !targetNumber;

  if (targetNumber) {
    const conflict = await checkInspectionNumberConflict(targetNumber);
    if (conflict) {
      return {
        error: `Report Number "${targetNumber}" is already in use by another inspection report.`,
        statusCode: 409,
      };
    }
  } else {
    targetNumber = await generateNextInspectionNumber();
  }

  let resolvedInspectorId = (params.assignedInspectorId || "").trim();
  let resolvedInspectorName = (params.assignedInspectorName || "").trim();

  if (resolvedInspectorId && !resolvedInspectorName) {
    const targetUser = await findStaffUserById(resolvedInspectorId);
    if (targetUser) {
      resolvedInspectorName = targetUser.name || targetUser.email;
    }
  }

  if (!resolvedInspectorId && !isAdminRole(actor.role)) {
    resolvedInspectorId = actor.id;
    resolvedInspectorName = actor.name || actor.email;
  }

  const shipmentWithWf = mergeShipmentDetailsWithWorkflow(params.shipmentDetails || {}, {
    createdById: actor.id,
    createdByName: actor.name || actor.email,
    createdByEmail: actor.email || "",
    createdByRole: actor.role || "",
    assignedInspectorId: resolvedInspectorId,
    assignedInspectorName: resolvedInspectorName,
    startedAt: null,
    startedById: "",
    startedByName: "",
    onHoldAt: null,
    holdReason: "",
    resumedAt: null,
    completedAt: null,
    completedByName: "",
    reopenedAt: null,
    enquiryId: params.enquiryId || "",
  });

  const recordData: Record<string, any> = {
    id: sbGenerateId(),
    userId: resolvedInspectorId || actor.id,
    createdById: actor.id,
    createdByName: actor.name || actor.email,
    assignedInspectorId: resolvedInspectorId,
    assignedInspectorName: resolvedInspectorName,
    inspectionNumber: targetNumber,
    poNumber: params.poNumber || "",
    poQuantity: Number(params.poQuantity) || 0,
    inspectionQuantity: Number(params.inspectionQuantity) || 0,
    factoryName: params.factoryName || "",
    agentName: "",
    season: "",
    buyerBrand: params.buyerBrand || "",
    styleNumber: params.styleNumber || "",
    productDescription: params.productDescription || "",
    inspectionDate: params.inspectionDate || new Date().toISOString().split("T")[0],
    inspectorName: resolvedInspectorName || params.inspectorName || "",
    visualAuditResult: "PASS",
    packingAuditResult: "PASS",
    overallResult: "PASS",
    comments: params.comments || "",
    itemsToCheck: "[]",
    shipmentDetails: shipmentWithWf,
    cartonDetails: "[]",
    capDetails: "[]",
    status: "NOT STARTED",
    currentVersion: 1,
    startedAt: null,
    startedById: "",
    startedByName: "",
    onHoldAt: null,
    holdReason: "",
    resumedAt: null,
    completedAt: null,
    completedByName: "",
    enquiryId: params.enquiryId || "",
  };

  let created: any = null;
  let attempts = 0;
  while (attempts < 5) {
    attempts++;
    try {
      created = await prismaOrFallback(
        () => prisma.inspection.create({ data: recordData as any }),
        () => sbCreateInspection(recordData)
      );
      break;
    } catch (err: any) {
      const isUniqueError =
        err?.code === "P2002" ||
        err?.code === "23505" ||
        err?.message?.includes("Unique constraint");
      if (isUniqueError && isAutoGenerated && attempts < 5) {
        await new Promise((r) => setTimeout(r, 60 + Math.random() * 120));
        recordData.inspectionNumber = await generateNextInspectionNumber();
        continue;
      }
      throw err;
    }
  }

  const creatorDisplay = `${actor.name || actor.email} (${formatRoleTitle(actor.role)})`;
  await recordInspectionAudit({
    inspectionId: created.id,
    versionNumber: 1,
    action: "CREATED",
    performedById: actor.id,
    performedByName: actor.name || actor.email,
    previousStatus: "",
    newStatus: "NOT STARTED",
    details: resolvedInspectorName
      ? `Created ${created.inspectionNumber} (NOT STARTED) by ${creatorDisplay} and assigned to ${resolvedInspectorName}`
      : `Created ${created.inspectionNumber} (NOT STARTED) by ${creatorDisplay}`,
  });

  return { inspection: enrichInspectionRecord(created) };
}

export async function transitionInspectionStatus(params: {
  id: string;
  actor: StaffActor;
  action: "start" | "hold" | "resume" | "complete" | "assign";
  reason?: string;
  assignedInspectorId?: string;
}) {
  const { id, actor, action, reason, assignedInspectorId } = params;
  const existing = await findInspectionByIdWithFallback(id);

  if (!existing) {
    return { error: "Inspection record not found", statusCode: 404 };
  }

  if (!canAccessInspectionRecord(existing, actor)) {
    return {
      error: "Forbidden: You do not have permission to update this inspection",
      statusCode: 403,
    };
  }

  const prevStatus = normalizeInspectionStatus(existing.status);
  const wf = extractWorkflowMeta(existing);
  const now = new Date();
  const nowIso = now.toISOString();
  const actorName = actor.name || actor.email || "QA Staff";

  if (action === "assign") {
    if (!isAdminRole(actor.role)) {
      return {
        error: "Only Admins or Super Admins can assign an inspector.",
        statusCode: 403,
      };
    }
    if (!assignedInspectorId) {
      return { error: "assignedInspectorId is required.", statusCode: 400 };
    }
    const targetInspector = await findStaffUserById(assignedInspectorId);
    if (!targetInspector || !targetInspector.isActive) {
      return { error: "Selected inspector account not found or inactive.", statusCode: 404 };
    }

    const updatedShipment = mergeShipmentDetailsWithWorkflow(existing.shipmentDetails, {
      assignedInspectorId: targetInspector.id,
      assignedInspectorName: targetInspector.name || targetInspector.email,
    });

    const patchData: Record<string, any> = {
      userId: targetInspector.id,
      assignedInspectorId: targetInspector.id,
      assignedInspectorName: targetInspector.name || targetInspector.email,
      inspectorName: targetInspector.name || targetInspector.email,
      shipmentDetails: updatedShipment,
    };

    const updated = await prismaOrFallback(
      () => prisma.inspection.update({ where: { id }, data: patchData }),
      () => sbUpdateInspection(id, patchData)
    );

    await recordInspectionAudit({
      inspectionId: id,
      versionNumber: existing.currentVersion || 1,
      action: "ASSIGNED",
      performedById: actor.id,
      performedByName: actorName,
      previousStatus: prevStatus,
      newStatus: prevStatus,
      details: `Assigned inspection to ${targetInspector.name || targetInspector.email}`,
    });

    return { inspection: enrichInspectionRecord(updated) };
  }

  if (prevStatus === "COMPLETED") {
    return {
      error:
        "This inspection is COMPLETED and locked. An Administrator must reopen it before making status changes.",
      statusCode: 409,
    };
  }

  let nextStatus: InspectionWorkflowStatus = prevStatus;
  let auditAction = "STATUS_UPDATED";
  let auditDetails = "";
  const wfPatch: Record<string, any> = {};
  const dbPatch: Record<string, any> = {};

  if (action === "start") {
    if (prevStatus !== "NOT STARTED") {
      return {
        error: `Inspection cannot be started from status "${prevStatus}".`,
        statusCode: 409,
      };
    }
    nextStatus = "IN PROGRESS";
    auditAction = "STARTED";
    // Preserve startedAt if somehow set earlier, otherwise record exact start time
    const startedIso = wf.startedAt || nowIso;
    wfPatch.startedAt = startedIso;
    wfPatch.startedById = wf.startedById || actor.id;
    wfPatch.startedByName = wf.startedByName || actorName;
    if (!wf.assignedInspectorId) {
      wfPatch.assignedInspectorId = actor.id;
      wfPatch.assignedInspectorName = actorName;
      dbPatch.assignedInspectorId = actor.id;
      dbPatch.assignedInspectorName = actorName;
    }
    dbPatch.startedAt = new Date(startedIso);
    dbPatch.startedById = wfPatch.startedById;
    dbPatch.startedByName = wfPatch.startedByName;
    if (!existing.inspectorName) {
      dbPatch.inspectorName = actorName;
    }
    auditDetails = `Started inspection by ${actorName}`;
  } else if (action === "hold") {
    if (prevStatus !== "IN PROGRESS" && prevStatus !== "NOT STARTED") {
      return {
        error: `Inspection cannot be placed ON HOLD from "${prevStatus}".`,
        statusCode: 409,
      };
    }
    const cleanReason = (reason || "").trim();
    nextStatus = "ON HOLD";
    auditAction = "ON_HOLD";
    wfPatch.onHoldAt = nowIso;
    wfPatch.holdReason = cleanReason;
    dbPatch.onHoldAt = now;
    dbPatch.holdReason = cleanReason;
    auditDetails = cleanReason
      ? `Placed ON HOLD by ${actorName}. Reason: ${cleanReason}`
      : `Placed ON HOLD by ${actorName}`;
  } else if (action === "resume") {
    if (prevStatus !== "ON HOLD") {
      return {
        error: `Only ON HOLD inspections can be resumed (current status: "${prevStatus}").`,
        statusCode: 409,
      };
    }
    nextStatus = "IN PROGRESS";
    auditAction = "RESUMED";
    wfPatch.resumedAt = nowIso;
    dbPatch.resumedAt = now;
    // Note: startedAt and onHoldAt remain preserved untouched
    auditDetails = `Resumed inspection (ON HOLD -> IN PROGRESS) by ${actorName}`;
  } else if (action === "complete") {
    nextStatus = "COMPLETED";
    auditAction = "COMPLETED";
    const startedIso = wf.startedAt || nowIso;
    wfPatch.startedAt = startedIso;
    wfPatch.startedById = wf.startedById || actor.id;
    wfPatch.startedByName = wf.startedByName || actorName;
    wfPatch.completedAt = nowIso;
    wfPatch.completedByName = actorName;

    if (!wf.startedAt) {
      dbPatch.startedAt = new Date(startedIso);
      dbPatch.startedById = actor.id;
      dbPatch.startedByName = actorName;
    }
    dbPatch.completedAt = now;
    dbPatch.completedByName = actorName;
    dbPatch.finalizedAt = now;
    dbPatch.finalizedBy = actorName;
    auditDetails = `Completed inspection Version ${existing.currentVersion || 1} by ${actorName}`;
  }

  dbPatch.status = nextStatus;
  dbPatch.shipmentDetails = mergeShipmentDetailsWithWorkflow(
    existing.shipmentDetails,
    wfPatch
  );

  const updated = await prismaOrFallback(
    () => prisma.inspection.update({ where: { id }, data: dbPatch }),
    () => sbUpdateInspection(id, dbPatch)
  );

  if (action === "complete") {
    const verNum = existing.currentVersion || 1;
    await prismaOrFallback(
      async () => {
        const hasVer = await prisma.inspectionVersion.findFirst({
          where: { inspectionId: id, versionNumber: verNum },
        });
        if (!hasVer) {
          await prisma.inspectionVersion.create({
            data: {
              inspectionId: id,
              versionNumber: verNum,
              excelFilePath: existing.excelFilePath || "",
              changeReason:
                verNum === 1
                  ? "Initial inspection completion"
                  : `Revision V${verNum} completion`,
              createdByName: actorName,
              inspectionPayload: JSON.stringify(existing),
            },
          });
        }
      },
      () =>
        sbCreateVersionSnapshot({
          inspectionId: id,
          versionNumber: verNum,
          excelFilePath: existing.excelFilePath || "",
          changeReason:
            verNum === 1
              ? "Initial inspection completion"
              : `Revision V${verNum} completion`,
          createdByName: actorName,
          inspectionPayload: JSON.stringify(existing),
        }).catch(() => null)
    );
  }

  await recordInspectionAudit({
    inspectionId: id,
    versionNumber: existing.currentVersion || 1,
    action: auditAction,
    performedById: actor.id,
    performedByName: actorName,
    previousStatus: prevStatus,
    newStatus: nextStatus,
    details: auditDetails,
  });

  return { inspection: enrichInspectionRecord(updated) };
}

export async function reopenCompletedInspection(params: {
  id: string;
  actor: StaffActor;
  changeReason: string;
}) {
  const { id, actor, changeReason } = params;
  if (!isAdminRole(actor.role)) {
    return {
      error: "Forbidden: Only Administrators can reopen a completed inspection report.",
      statusCode: 403,
    };
  }

  const trimmedReason = (changeReason || "").trim();
  if (!trimmedReason) {
    return {
      error: "A valid Reason for Change is mandatory when reopening a completed inspection.",
      statusCode: 400,
    };
  }

  const existing = await findInspectionByIdWithFallback(id);
  if (!existing) {
    return { error: "Inspection record not found", statusCode: 404 };
  }

  const currentVer = existing.currentVersion || 1;
  const nextVer = currentVer + 1;
  const actorName = actor.name || actor.email || "Administrator";
  const prevStatus = normalizeInspectionStatus(existing.status);
  const nowIso = new Date().toISOString();

  // Preserve snapshot of completed version before reopening
  await prismaOrFallback(
    () =>
      prisma.inspectionVersion.create({
        data: {
          inspectionId: id,
          versionNumber: currentVer,
          excelFilePath: existing.excelFilePath || "",
          changeReason: trimmedReason,
          createdByName: actorName,
          inspectionPayload: JSON.stringify(existing),
        },
      }),
    () =>
      sbCreateVersionSnapshot({
        inspectionId: id,
        versionNumber: currentVer,
        excelFilePath: existing.excelFilePath || "",
        changeReason: trimmedReason,
        createdByName: actorName,
        inspectionPayload: JSON.stringify(existing),
      }).catch(() => null)
  );

  const updatedShipment = mergeShipmentDetailsWithWorkflow(existing.shipmentDetails, {
    reopenedAt: nowIso,
  });

  const patchData: Record<string, any> = {
    status: "IN PROGRESS",
    currentVersion: nextVer,
    shipmentDetails: updatedShipment,
  };

  const updated = await prismaOrFallback(
    () => prisma.inspection.update({ where: { id }, data: patchData }),
    () => sbUpdateInspection(id, patchData)
  );

  await recordInspectionAudit({
    inspectionId: id,
    versionNumber: nextVer,
    action: "REOPENED",
    performedById: actor.id,
    performedByName: actorName,
    previousStatus: prevStatus,
    newStatus: "IN PROGRESS",
    details: `Reopened completed report as Version ${nextVer}. Reason: ${trimmedReason}`,
  });

  return {
    nextVersion: nextVer,
    inspection: enrichInspectionRecord(updated),
  };
}
