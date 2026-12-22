import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireStaff } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { error } = await requireStaff(req);
  if (error) return error;

  try {
    let existingNumbers: string[] = [];

    try {
      const records = await prisma.inspection.findMany({
        select: { inspectionNumber: true },
      });
      existingNumbers = records.map((r: { inspectionNumber: string }) => r.inspectionNumber);
    } catch {
      const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
      const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "").trim();
      if (supabaseUrl && serviceKey) {
        const res = await fetch(`${supabaseUrl}/rest/v1/Inspection?select=inspectionNumber`, {
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
          },
          cache: "no-store",
        });
        if (res.ok) {
          const rows = await res.json();
          existingNumbers = rows.map((r: any) => r.inspectionNumber);
        }
      }
    }

    let maxNum = 0;
    for (const numStr of existingNumbers) {
      const match = numStr?.match(/^FI_MPSS_(\d+)$/i);
      if (match) {
        const num = parseInt(match[1], 10);
        if (!isNaN(num) && num > maxNum) {
          maxNum = num;
        }
      }
    }

    if (maxNum === 0 && existingNumbers.length > 0) {
      maxNum = existingNumbers.length;
    }

    const nextNum = maxNum + 1;
    const candidate = `FI_MPSS_${nextNum.toString().padStart(4, "0")}`;

    return NextResponse.json(
      {
        success: true,
        nextNumber: candidate,
        count: existingNumbers.length,
      },
      { headers: { "Cache-Control": "private, no-store, max-age=0, must-revalidate" } }
    );
  } catch (err) {
    console.error("[NEXT-NUMBER ERROR]", err);
    return NextResponse.json(
      { success: true, nextNumber: "FI_MPSS_0001" },
      { headers: { "Cache-Control": "private, no-store, max-age=0, must-revalidate" } }
    );
  }
}
