import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { NO_STORE_HEADERS, transitionInspectionStatus } from "@/lib/inspection-service";

export const dynamic = "force-dynamic";

const ALLOWED_ACTIONS = new Set(["start", "hold", "resume", "complete", "assign"]);

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireStaff(req);
  if (error) return error;

  try {
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const action = typeof body?.action === "string" ? body.action.trim().toLowerCase() : "";

    if (!ALLOWED_ACTIONS.has(action)) {
      return NextResponse.json(
        { error: "Invalid action. Allowed: start, hold, resume, complete, assign." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const result = await transitionInspectionStatus({
      id,
      actor: user!,
      action: action as "start" | "hold" | "resume" | "complete" | "assign",
      reason: typeof body?.reason === "string" ? body.reason : "",
      assignedInspectorId:
        typeof body?.assignedInspectorId === "string" ? body.assignedInspectorId : "",
    });

    if ("error" in result && result.error) {
      return NextResponse.json(
        { error: result.error },
        { status: result.statusCode || 400, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        inspection: result.inspection,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    console.error("[INSPECTION STATUS TRANSITION ERROR]", err);
    return NextResponse.json(
      { error: err?.message || "Failed to update inspection status" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
