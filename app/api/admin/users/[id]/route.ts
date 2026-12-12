/**
 * PATCH /api/admin/users/[id]  — Update role (admin <-> inspector), toggle active status,
 *                                 generate & set temporary password (Option A),
 *                                 reveal short-lived temporary handover password (Option B),
 *                                 or send Supabase password recovery link (Option C).
 * DELETE /api/admin/users/[id] — Protected against Super Admin removal.
 * Restricted strictly to SUPERADMIN (admin@mpss.com).
 */
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, requireSuperAdmin } from "@/lib/auth";
import {
  HANDOVER_TTL_MINUTES,
  decryptHandoverSecret,
  encryptHandoverSecret,
  generateServerTemporaryPassword,
} from "@/lib/handover-crypto";
import {
  ASSIGNABLE_STAFF_ROLES,
  ROLES,
  formatRoleBadgeLabel,
  isProtectedSuperAdminAccount,
  normalizeRole,
} from "@/lib/roles";
import {
  setSupabaseUserPassword,
  syncSupabaseUserRoleAndStatus,
  triggerSupabasePasswordRecovery,
} from "@/lib/supabase-auth-admin";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0, must-revalidate",
};

const USER_SAFE_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  emailVerified: true,
  mustChangePassword: true,
  tempHandoverCipher: true,
  tempHandoverExpiresAt: true,
  supabaseUid: true,
  roleUpdatedBy: true,
  roleUpdatedAt: true,
  lastLogin: true,
  createdAt: true,
  updatedAt: true,
} as const;

function sanitizeUserResponse(u: any) {
  const { tempHandoverCipher, tempHandoverExpiresAt, ...rest } = u;
  const hasActiveHandover = Boolean(
    tempHandoverCipher &&
      tempHandoverExpiresAt &&
      new Date(tempHandoverExpiresAt) > new Date()
  );
  return {
    ...rest,
    hasActiveHandover,
    tempHandoverExpiresAt: hasActiveHandover ? tempHandoverExpiresAt : null,
    roleLabel: formatRoleBadgeLabel(u.role),
    isProtectedSuperAdmin: isProtectedSuperAdminAccount(u.email, u.role),
  };
}

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { user: superAdmin, error } = await requireSuperAdmin(request);
  if (error) return error;

  try {
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));

    const target = await prisma.user.findUnique({
      where: { id },
      select: USER_SAFE_SELECT,
    });

    if (!target) {
      return Response.json(
        { success: false, message: "User account not found." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const isProtected =
      target.id === superAdmin!.id ||
      isProtectedSuperAdminAccount(target.email, target.role);

    if (isProtected) {
      return Response.json(
        {
          success: false,
          message:
            "The primary Super Admin account is protected and cannot be modified, demoted, or deactivated.",
        },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    // Option C: Send Password Reset Link via Supabase Auth
    if (body?.action === "send_password_reset") {
      const recovery = await triggerSupabasePasswordRecovery({
        email: target.email,
        name: target.name,
        role: target.role,
        supabaseUid: target.supabaseUid,
        requestUrl: request.url,
        originHeader: request.headers.get("origin"),
      });

      if (recovery.supabaseUid && recovery.supabaseUid !== target.supabaseUid) {
        await prisma.user.update({
          where: { id: target.id },
          data: { supabaseUid: recovery.supabaseUid },
        });
      }

      await prisma.roleAuditLog.create({
        data: {
          targetUserId: target.id,
          targetEmail: target.email,
          action: "PASSWORD_RESET",
          previousRole: target.role,
          newRole: target.role,
          changedByUserId: superAdmin!.id,
          changedByEmail: superAdmin!.email,
          details: recovery.emailSent
            ? "Password reset email sent via Supabase Auth"
            : `Email delivery blocked (${recovery.deliveryError || "SMTP quota"}); fallback link generated`,
        },
      });

      if (!recovery.emailSent) {
        return Response.json(
          {
            success: false,
            emailSent: false,
            setupLink: recovery.actionLink || null,
            message:
              recovery.deliveryError ||
              "Supabase could not deliver the reset email. Use Reset Password to generate a temporary password or share the fallback link.",
          },
          { status: 502, headers: NO_STORE_HEADERS }
        );
      }

      return Response.json(
        {
          success: true,
          emailSent: true,
          message: `Password reset link sent to ${target.email} via Supabase Authentication.`,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    // Option A: Generate & Set Temporary Password via Supabase Admin API + Encrypted Short-Lived Handover
    if (body?.action === "set_temporary_password") {
      const suppliedPw =
        typeof body?.temporaryPassword === "string"
          ? body.temporaryPassword.trim()
          : "";
      const tempPassword =
        suppliedPw.length > 0 ? suppliedPw : generateServerTemporaryPassword(14);
      const requirePasswordChange =
        typeof body?.requirePasswordChange === "boolean"
          ? body.requirePasswordChange
          : true;

      if (tempPassword.length < 8 || tempPassword.length > 128) {
        return Response.json(
          {
            success: false,
            message: "Temporary password must be between 8 and 128 characters.",
          },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const supabaseUid = await setSupabaseUserPassword({
        supabaseUid: target.supabaseUid,
        email: target.email,
        name: target.name,
        role: target.role,
        password: tempPassword,
        banInactive: !target.isActive,
      });

      const hashedPassword = await hashPassword(tempPassword);
      const handoverCipher = encryptHandoverSecret(tempPassword);
      const handoverExpiresAt = new Date(
        Date.now() + HANDOVER_TTL_MINUTES * 60 * 1000
      );

      const updated = await prisma.user.update({
        where: { id: target.id },
        data: {
          password: hashedPassword,
          supabaseUid,
          emailVerified: true,
          mustChangePassword: requirePasswordChange,
          tempHandoverCipher: handoverCipher,
          tempHandoverExpiresAt: handoverExpiresAt,
          tokenVersion: { increment: 1 },
        },
        select: USER_SAFE_SELECT,
      });

      await prisma.roleAuditLog.create({
        data: {
          targetUserId: updated.id,
          targetEmail: updated.email,
          action: "TEMPORARY_PASSWORD_SET",
          previousRole: updated.role,
          newRole: updated.role,
          changedByUserId: superAdmin!.id,
          changedByEmail: superAdmin!.email,
          details: `Temporary password generated via Supabase Admin API (${HANDOVER_TTL_MINUTES} min handover window)`,
        },
      });

      return Response.json(
        {
          success: true,
          user: sanitizeUserResponse(updated),
          temporaryPassword: tempPassword,
          expiresAt: handoverExpiresAt.toISOString(),
          mustChangePassword: requirePasswordChange,
          message: `Newly generated temporary password set for ${updated.email}.`,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    // Option B: View Temporary Password (Short-Lived Authorized Handover Reveal)
    if (body?.action === "reveal_temporary_password") {
      const now = new Date();
      if (
        !target.tempHandoverCipher ||
        !target.tempHandoverExpiresAt ||
        new Date(target.tempHandoverExpiresAt) <= now
      ) {
        await prisma.user.update({
          where: { id: target.id },
          data: { tempHandoverCipher: null, tempHandoverExpiresAt: null },
        });
        return Response.json(
          {
            success: false,
            expired: true,
            message:
              "No active temporary password handover is available (it has expired or the user already updated their password). Generate a new temporary password under Reset Password.",
          },
          { status: 410, headers: NO_STORE_HEADERS }
        );
      }

      const plainTemp = decryptHandoverSecret(target.tempHandoverCipher);
      if (!plainTemp) {
        await prisma.user.update({
          where: { id: target.id },
          data: { tempHandoverCipher: null, tempHandoverExpiresAt: null },
        });
        return Response.json(
          {
            success: false,
            expired: true,
            message:
              "Handover token could not be decrypted or expired. Generate a new temporary password.",
          },
          { status: 410, headers: NO_STORE_HEADERS }
        );
      }

      await prisma.roleAuditLog.create({
        data: {
          targetUserId: target.id,
          targetEmail: target.email,
          action: "TEMPORARY_PASSWORD_REVEALED",
          previousRole: target.role,
          newRole: target.role,
          changedByUserId: superAdmin!.id,
          changedByEmail: superAdmin!.email,
          details: "Super Admin revealed active temporary handover password",
        },
      });

      return Response.json(
        {
          success: true,
          temporaryPassword: plainTemp,
          expiresAt: target.tempHandoverExpiresAt.toISOString(),
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    const updateData: Record<string, any> = {};
    const auditActions: Array<{
      action: string;
      previousRole: string;
      newRole: string;
      details: string;
    }> = [];

    let nextRole = target.role;
    let nextActive = target.isActive;

    if (body?.role !== undefined) {
      const requestedRole = normalizeRole(body.role);
      if (requestedRole === ROLES.SUPERADMIN) {
        return Response.json(
          {
            success: false,
            message: "Privilege escalation blocked: SUPERADMIN role cannot be assigned.",
          },
          { status: 403, headers: NO_STORE_HEADERS }
        );
      }
      if (!ASSIGNABLE_STAFF_ROLES.includes(requestedRole as any)) {
        return Response.json(
          { success: false, message: "Role must be ADMIN or INSPECTOR." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      if (requestedRole !== target.role) {
        nextRole = requestedRole;
        updateData.role = requestedRole;
        updateData.roleUpdatedBy = superAdmin!.email;
        updateData.roleUpdatedAt = new Date();
        auditActions.push({
          action: "ROLE_CHANGE",
          previousRole: target.role,
          newRole: requestedRole,
          details: `Role changed from ${formatRoleBadgeLabel(target.role)} to ${formatRoleBadgeLabel(requestedRole)}`,
        });
      }
    }

    if (typeof body?.isActive === "boolean" && body.isActive !== target.isActive) {
      nextActive = body.isActive;
      updateData.isActive = body.isActive;
      updateData.roleUpdatedBy = superAdmin!.email;
      updateData.roleUpdatedAt = new Date();
      if (!body.isActive) {
        updateData.tempHandoverCipher = null;
        updateData.tempHandoverExpiresAt = null;
      }
      auditActions.push({
        action: body.isActive ? "ACTIVATE" : "DEACTIVATE",
        previousRole: nextRole,
        newRole: nextRole,
        details: body.isActive ? "Account activated" : "Account deactivated",
      });
    }

    if (Object.keys(updateData).length === 0) {
      return Response.json(
        {
          success: true,
          user: sanitizeUserResponse(target),
          message: "No changes were needed.",
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    // Increment tokenVersion so existing JWT sessions with previous role/status are immediately revoked
    updateData.tokenVersion = { increment: 1 };

    const syncedUid = await syncSupabaseUserRoleAndStatus({
      supabaseUid: target.supabaseUid,
      email: target.email,
      role: nextRole,
      isActive: nextActive,
    });
    if (syncedUid && syncedUid !== target.supabaseUid) {
      updateData.supabaseUid = syncedUid;
    }

    const updated = await prisma.user.update({
      where: { id: target.id },
      data: updateData,
      select: USER_SAFE_SELECT,
    });

    for (const log of auditActions) {
      await prisma.roleAuditLog.create({
        data: {
          targetUserId: updated.id,
          targetEmail: updated.email,
          action: log.action,
          previousRole: log.previousRole,
          newRole: log.newRole,
          changedByUserId: superAdmin!.id,
          changedByEmail: superAdmin!.email,
          details: log.details,
        },
      });
    }

    return Response.json(
      {
        success: true,
        user: sanitizeUserResponse(updated),
        message: "User access updated and active sessions refreshed.",
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    console.error("PATCH /api/admin/users/[id] error:", err);
    return Response.json(
      { success: false, message: err?.message || "Failed to update user account." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const { user: superAdmin, error } = await requireSuperAdmin(request);
  if (error) return error;

  const { id } = await context.params;
  const target = await prisma.user.findUnique({
    where: { id },
    select: { id: true, email: true, role: true },
  });

  if (!target) {
    return Response.json(
      { success: false, message: "User account not found." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  if (
    target.id === superAdmin!.id ||
    isProtectedSuperAdminAccount(target.email, target.role)
  ) {
    return Response.json(
      {
        success: false,
        message: "The Super Admin account cannot be deleted.",
      },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  await prisma.user.update({
    where: { id: target.id },
    data: {
      isActive: false,
      tempHandoverCipher: null,
      tempHandoverExpiresAt: null,
      tokenVersion: { increment: 1 },
      roleUpdatedBy: superAdmin!.email,
      roleUpdatedAt: new Date(),
    },
  });

  await syncSupabaseUserRoleAndStatus({
    email: target.email,
    role: target.role,
    isActive: false,
  });

  await prisma.roleAuditLog.create({
    data: {
      targetUserId: target.id,
      targetEmail: target.email,
      action: "DEACTIVATE",
      previousRole: target.role,
      newRole: target.role,
      changedByUserId: superAdmin!.id,
      changedByEmail: superAdmin!.email,
      details: "Account deactivated via delete protection policy",
    },
  });

  return Response.json(
    {
      success: true,
      message: "User account deactivated cleanly (audit trail preserved).",
    },
    { headers: NO_STORE_HEADERS }
  );
}
