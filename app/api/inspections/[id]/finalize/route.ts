import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { NO_STORE_HEADERS, transitionInspectionStatus } from "@/lib/inspection-service";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireStaff(req);
  if (error) return error;

  try {
    const { id } = await params;
    const result = await transitionInspectionStatus({
      id,
      actor: user!,
      action: "complete",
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
        message: `Inspection ${result.inspection.inspectionNumber} marked COMPLETED successfully`,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    console.error("Error completing inspection:", err);
    return NextResponse.json(
      { error: err?.message || "Completion failed" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
