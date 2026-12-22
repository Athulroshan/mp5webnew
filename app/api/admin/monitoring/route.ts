import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import {
  findStaffInspectors,
  loadScopedInspections,
  NO_STORE_HEADERS,
} from "@/lib/inspection-service";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/monitoring
 * Admin & Super Admin only: live inspection monitoring dashboard backed by real Inspection records.
 */
export async function GET(req: NextRequest) {
  const { user, error } = await requireAdmin(req);
  if (error) return error;

  try {
    const { searchParams } = new URL(req.url);
    const inspectorId = searchParams.get("inspectorId") || "all";
    const status = searchParams.get("status") || "all";
    const dateFrom = searchParams.get("dateFrom") || "";
    const dateTo = searchParams.get("dateTo") || "";
    const q = searchParams.get("q") || "";

    const [{ inspections, summary }, inspectors] = await Promise.all([
      loadScopedInspections({
        actor: user!,
        statusFilter: status,
        inspectorIdFilter: inspectorId,
        search: q,
        dateFrom,
        dateTo,
      }),
      findStaffInspectors(),
    ]);

    return NextResponse.json(
      {
        success: true,
        summary,
        inspections,
        inspectors,
        serverTime: new Date().toISOString(),
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    console.error("[ADMIN MONITORING GET ERROR]", err);
    return NextResponse.json(
      { success: false, message: err?.message || "Failed to load inspection monitoring data" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
