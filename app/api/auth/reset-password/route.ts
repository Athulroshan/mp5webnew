/**
 * POST /api/auth/reset-password
 * Verifies a Supabase recovery token (accessToken or tokenHash), updates password in Supabase Auth & local User,
 * clears mustChangePassword, and increments tokenVersion to invalidate older sessions.
 */
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";
import { isStaffRole } from "@/lib/roles";
import { updateSupabasePasswordWithRecoveryToken } from "@/lib/supabase-auth-admin";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const accessToken =
      typeof body?.accessToken === "string" ? body.accessToken.trim() : "";
    const tokenHash =
      typeof body?.tokenHash === "string" ? body.tokenHash.trim() : "";
    const recoveryType =
      typeof body?.type === "string" ? body.type.trim() : "recovery";
    const newPassword =
      typeof body?.newPassword === "string" ? body.newPassword : "";

    if (!accessToken && !tokenHash) {
      return Response.json(
        { success: false, message: "Invalid or missing password reset token." },
        { status: 400 }
      );
    }

    if (!newPassword || newPassword.length < 8) {
      return Response.json(
        { success: false, message: "Password must be at least 8 characters long." },
        { status: 400 }
      );
    }

    const sbUser = await updateSupabasePasswordWithRecoveryToken({
      accessToken: accessToken || undefined,
      tokenHash: tokenHash || undefined,
      type: recoveryType || "recovery",
      newPassword,
    });

    const dbUser = await prisma.user.findFirst({
      where: { email: { equals: sbUser.email.toLowerCase(), mode: "insensitive" } },
      select: { id: true, email: true, role: true, isActive: true },
    });

    if (!dbUser || !dbUser.isActive || !isStaffRole(dbUser.role)) {
      return Response.json(
        { success: false, message: "Account is inactive or not authorized." },
        { status: 403 }
      );
    }

    const passwordHash = await hashPassword(newPassword);
    await prisma.user.update({
      where: { id: dbUser.id },
      data: {
        password: passwordHash,
        supabaseUid: sbUser.uid,
        emailVerified: true,
        mustChangePassword: false,
        tempHandoverCipher: null,
        tempHandoverExpiresAt: null,
        tokenVersion: { increment: 1 },
      },
    });

    await prisma.roleAuditLog.create({
      data: {
        targetUserId: dbUser.id,
        targetEmail: dbUser.email,
        action: "PASSWORD_RESET",
        previousRole: dbUser.role,
        newRole: dbUser.role,
        changedByUserId: dbUser.id,
        changedByEmail: dbUser.email,
        details: "Password updated via recovery link",
      },
    });

    const res = Response.json(
      {
        success: true,
        message: "Password updated successfully. You can now sign in with your new password.",
      },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } }
    );
    res.headers.set("Set-Cookie", "auth_token=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0");
    return res;
  } catch (error: any) {
    console.error("Reset password error:", error);
    return Response.json(
      { success: false, message: error?.message || "Failed to reset password." },
      { status: 400 }
    );
  }
}
