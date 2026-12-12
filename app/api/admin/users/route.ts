/**
 * GET /api/admin/users  — List staff accounts (SUPERADMIN / ADMIN / INSPECTOR) + role audit log
 * POST /api/admin/users — Securely invite/create a new Admin or Inspector account via Supabase Admin API
 * Restricted strictly to SUPERADMIN (admin@mpss.com).
 */
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, requireSuperAdmin } from "@/lib/auth";
import {
  ASSIGNABLE_STAFF_ROLES,
  ROLES,
  formatRoleBadgeLabel,
  isProtectedSuperAdminAccount,
  normalizeRole,
} from "@/lib/roles";
import { createOrInviteSupabaseStaffUser } from "@/lib/supabase-auth-admin";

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

export async function GET(request: NextRequest) {
  const { error } = await requireSuperAdmin(request);
  if (error) return error;

  try {
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") || "").trim();
    const roleFilter = normalizeRole(searchParams.get("role") || "all");
    const statusFilter = (searchParams.get("status") || "all").trim().toLowerCase();

    const staffRoles = [ROLES.SUPERADMIN, ROLES.ADMIN, ROLES.INSPECTOR];
    const where: any = {
      role: staffRoles.includes(roleFilter as any)
        ? roleFilter
        : { in: staffRoles },
    };

    if (statusFilter === "active") where.isActive = true;
    if (statusFilter === "inactive") where.isActive = false;

    if (q) {
      where.OR = [
        { name: { contains: q, mode: "insensitive" } },
        { email: { contains: q, mode: "insensitive" } },
      ];
    }

    const now = new Date();
    // Run stale handover expiry alongside staff queries to avoid an extra DB roundtrip
    const [, users, allStaffForCounts, auditLogs] = await Promise.all([
      prisma.user
        .updateMany({
          where: { tempHandoverExpiresAt: { lte: now } },
          data: { tempHandoverCipher: null, tempHandoverExpiresAt: null },
        })
        .catch(() => null),
      prisma.user.findMany({
        where,
        select: USER_SAFE_SELECT,
        orderBy: [{ createdAt: "asc" }],
      }),
      prisma.user.findMany({
        where: { role: { in: staffRoles } },
        select: { role: true, isActive: true },
      }),
      prisma.roleAuditLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
    ]);

    const stats = {
      totalUsers: allStaffForCounts.length,
      activeAdmins: allStaffForCounts.filter(
        (u: { role: string; isActive: boolean }) =>
          (u.role === ROLES.ADMIN || u.role === ROLES.SUPERADMIN) && u.isActive
      ).length,
      activeInspectors: allStaffForCounts.filter(
        (u: { role: string; isActive: boolean }) =>
          u.role === ROLES.INSPECTOR && u.isActive
      ).length,
      deactivatedAccounts: allStaffForCounts.filter(
        (u: { isActive: boolean }) => !u.isActive
      ).length,
    };

    return Response.json(
      {
        success: true,
        users: users.map((u: any) => {
          const {
            tempHandoverCipher,
            tempHandoverExpiresAt,
            ...safeUser
          } = u;
          const hasActiveHandover = Boolean(
            tempHandoverCipher &&
              tempHandoverExpiresAt &&
              new Date(tempHandoverExpiresAt) > now
          );
          return {
            ...safeUser,
            hasActiveHandover,
            tempHandoverExpiresAt: hasActiveHandover ? tempHandoverExpiresAt : null,
            roleLabel: formatRoleBadgeLabel(u.role),
            isProtectedSuperAdmin: isProtectedSuperAdminAccount(u.email, u.role),
          };
        }),
        stats,
        auditLogs,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("GET /api/admin/users error:", err);
    return Response.json(
      { success: false, message: "Failed to load user accounts." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(request: NextRequest) {
  const { user: superAdmin, error } = await requireSuperAdmin(request);
  if (error) return error;

  try {
    const body = await request.json().catch(() => ({}));
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const requestedRole = normalizeRole(body?.role);
    const initialPassword =
      typeof body?.initialPassword === "string" ? body.initialPassword : "";

    if (!name || name.length < 2 || name.length > 100) {
      return Response.json(
        { success: false, message: "Full name is required (2–100 characters)." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (
      !email ||
      email.length > 180 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ||
      /\.(local|invalid|test)$/i.test(email)
    ) {
      return Response.json(
        {
          success: false,
          message:
            "Please enter a real, valid email address (dummy domains are not allowed for account setup and password recovery).",
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (requestedRole === ROLES.SUPERADMIN) {
      return Response.json(
        {
          success: false,
          message: "SUPERADMIN role cannot be assigned or duplicated.",
        },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    if (!ASSIGNABLE_STAFF_ROLES.includes(requestedRole as any)) {
      return Response.json(
        {
          success: false,
          message: "Role must be either ADMIN or INSPECTOR.",
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (initialPassword && initialPassword.length < 8) {
      return Response.json(
        {
          success: false,
          message: "Initial password must be at least 8 characters if provided.",
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const existingUser = await prisma.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" } },
      select: { id: true, email: true },
    });

    if (existingUser) {
      return Response.json(
        { success: false, message: "An account with this email address already exists." },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    const authResult = await createOrInviteSupabaseStaffUser({
      email,
      name,
      role: requestedRole as "admin" | "inspector",
      initialPassword: initialPassword || undefined,
      requestUrl: request.url,
      originHeader: request.headers.get("origin"),
    });

    const passwordToStore = initialPassword
      ? await hashPassword(initialPassword)
      : "__SUPABASE_AUTH__";

    const createdUser = await prisma.user.create({
      data: {
        name,
        email,
        password: passwordToStore,
        role: requestedRole,
        supabaseUid: authResult.supabaseUid,
        tokenVersion: 1,
        isActive: true,
        emailVerified: Boolean(initialPassword),
        roleUpdatedBy: superAdmin!.email,
        roleUpdatedAt: new Date(),
      },
      select: USER_SAFE_SELECT,
    });

    await prisma.roleAuditLog.create({
      data: {
        targetUserId: createdUser.id,
        targetEmail: createdUser.email,
        action: authResult.emailSent ? "INVITE_USER" : "CREATE_USER",
        previousRole: "",
        newRole: requestedRole,
        changedByUserId: superAdmin!.id,
        changedByEmail: superAdmin!.email,
        details: `Created ${formatRoleBadgeLabel(requestedRole)} account (${authResult.deliveryMethod})`,
      },
    });

    return Response.json(
      {
        success: true,
        user: {
          ...createdUser,
          roleLabel: formatRoleBadgeLabel(createdUser.role),
          isProtectedSuperAdmin: false,
        },
        deliveryMethod: authResult.deliveryMethod,
        emailSent: authResult.emailSent,
        setupLink: authResult.actionLink || null,
        warning: authResult.warning || null,
        message: authResult.emailSent
          ? `Invitation sent to ${createdUser.email} with ${formatRoleBadgeLabel(requestedRole)} role.`
          : `Created ${formatRoleBadgeLabel(requestedRole)} account for ${createdUser.email}.`,
      },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    console.error("POST /api/admin/users error:", err);
    return Response.json(
      { success: false, message: err?.message || "Failed to create user account." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
