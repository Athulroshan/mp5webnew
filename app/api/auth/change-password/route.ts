/**
 * POST /api/auth/change-password
 * Allows an authenticated Admin/Inspector to update their password (including forced change after temporary password).
 */
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { comparePassword, hashPassword, requireAuth, signToken } from "@/lib/auth";
import {
  setSupabaseUserPassword,
  verifySupabasePasswordLogin,
} from "@/lib/supabase-auth-admin";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const { user, error } = await requireAuth(request);
  if (error) return error;

  if (!user || user.id === "admin") {
    return Response.json(
      { success: false, message: "Built-in shortcut accounts cannot use this endpoint." },
      { status: 400 }
    );
  }

  try {
    const body = await request.json().catch(() => ({}));
    const currentPassword =
      typeof body?.currentPassword === "string" ? body.currentPassword : "";
    const newPassword =
      typeof body?.newPassword === "string" ? body.newPassword : "";

    if (!currentPassword || !newPassword) {
      return Response.json(
        { success: false, message: "Current password and new password are required." },
        { status: 400 }
      );
    }

    if (newPassword.length < 8 || newPassword.length > 128) {
      return Response.json(
        { success: false, message: "New password must be between 8 and 128 characters." },
        { status: 400 }
      );
    }

    if (newPassword === currentPassword) {
      return Response.json(
        { success: false, message: "New password must be different from your temporary password." },
        { status: 400 }
      );
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: {
        id: true,
        name: true,
        email: true,
        password: true,
        role: true,
        isActive: true,
        supabaseUid: true,
      },
    });

    if (!dbUser || !dbUser.isActive) {
      return Response.json(
        { success: false, message: "Account is not active." },
        { status: 403 }
      );
    }

    let validCurrent = false;
    if (dbUser.password && dbUser.password.startsWith("$2")) {
      validCurrent = await comparePassword(currentPassword, dbUser.password);
    }
    if (!validCurrent) {
      const sbCheck = await verifySupabasePasswordLogin(dbUser.email, currentPassword);
      if (sbCheck) validCurrent = true;
    }

    if (!validCurrent) {
      return Response.json(
        { success: false, message: "Current temporary password is incorrect." },
        { status: 401 }
      );
    }

    const supabaseUid = await setSupabaseUserPassword({
      supabaseUid: dbUser.supabaseUid,
      email: dbUser.email,
      name: dbUser.name,
      role: dbUser.role,
      password: newPassword,
    });

    const newHash = await hashPassword(newPassword);
    const updated = await prisma.user.update({
      where: { id: dbUser.id },
      data: {
        password: newHash,
        supabaseUid,
        mustChangePassword: false,
        tempHandoverCipher: null,
        tempHandoverExpiresAt: null,
        emailVerified: true,
        tokenVersion: { increment: 1 },
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        tokenVersion: true,
        mustChangePassword: true,
      },
    });

    await prisma.roleAuditLog.create({
      data: {
        targetUserId: updated.id,
        targetEmail: updated.email,
        action: "PASSWORD_CHANGED",
        previousRole: updated.role,
        newRole: updated.role,
        changedByUserId: updated.id,
        changedByEmail: updated.email,
        details: "User completed mandatory password update",
      },
    });

    const token = signToken(updated.id, updated.tokenVersion);
    const res = Response.json(
      {
        success: true,
        message: "Your password has been updated successfully.",
        data: {
          user: {
            id: updated.id,
            name: updated.name,
            email: updated.email,
            role: updated.role,
            mustChangePassword: updated.mustChangePassword,
          },
          token,
        },
      },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } }
    );
    res.headers.set(
      "Set-Cookie",
      `auth_token=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800`
    );
    return res;
  } catch (err: any) {
    console.error("POST /api/auth/change-password error:", err);
    return Response.json(
      { success: false, message: err?.message || "Failed to update password." },
      { status: 500 }
    );
  }
}
