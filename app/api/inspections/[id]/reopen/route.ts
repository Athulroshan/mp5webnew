import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { NO_STORE_HEADERS, reopenCompletedInspection } from "@/lib/inspection-service";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  // Controlled action: Strictly ADMIN / SUPERADMIN only
  const { user, error } = await requireAdmin(req);
  if (error) return error;

  try {
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const changeReason = typeof body?.changeReason === "string" ? body.changeReason : "";

    const result = await reopenCompletedInspection({
      id,
      actor: user!,
      changeReason,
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
        nextVersion: result.nextVersion,
        inspection: result.inspection,
        message: `Inspection ${result.inspection.inspectionNumber} reopened as Version ${result.nextVersion} (IN PROGRESS)`,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    console.error("Error reopening inspection:", err);
    return NextResponse.json(
      { error: err?.message || "Reopen failed" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
