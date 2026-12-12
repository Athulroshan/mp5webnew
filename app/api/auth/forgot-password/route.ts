/**
 * POST /api/auth/forgot-password
 * Sends Supabase password recovery instructions to active Admin, Super Admin, or Inspector emails.
 */
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { isStaffRole } from "@/lib/roles";
import { triggerSupabasePasswordRecovery } from "@/lib/supabase-auth-admin";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      return Response.json(
        { success: false, message: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    const user = await prisma.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" } },
      select: { id: true, name: true, email: true, role: true, isActive: true, supabaseUid: true },
    });

    // Generic response prevents account enumeration
    const genericMsg =
      "If an active Admin, Super Admin, or Inspector account matches this email, password reset instructions have been sent.";

    if (!user || !user.isActive || !isStaffRole(user.role)) {
      return Response.json(
        { success: true, message: genericMsg },
        { headers: { "Cache-Control": "private, no-store, max-age=0" } }
      );
    }

    const recovery = await triggerSupabasePasswordRecovery({
      email: user.email,
      name: user.name,
      role: user.role,
      supabaseUid: user.supabaseUid,
      requestUrl: request.url,
      originHeader: request.headers.get("origin"),
    });

    if (recovery.supabaseUid && recovery.supabaseUid !== user.supabaseUid) {
      await prisma.user.update({
        where: { id: user.id },
        data: { supabaseUid: recovery.supabaseUid },
      });
    }

    return Response.json(
      {
        success: true,
        emailSent: recovery.emailSent,
        message: recovery.emailSent
          ? genericMsg
          : "Recovery email delivery is temporarily limited by mail quota. Please contact your Super Admin for a reset link.",
      },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } }
    );
  } catch (error: any) {
    console.error("Forgot password error:", error);
    return Response.json(
      { success: false, message: "Unable to process password recovery request right now." },
      { status: 500 }
    );
  }
}
