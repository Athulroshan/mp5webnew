/**
 * POST /api/auth/login
 * Authenticate Admin, Super Admin, and Inspector accounts and return versioned JWT session.
 */
import { prisma } from "@/lib/prisma";
import { comparePassword, hashPassword, signToken } from "@/lib/auth";
import { isStaffRole } from "@/lib/roles";
import { verifySupabasePasswordLogin } from "@/lib/supabase-auth-admin";
import { sbFindUserByEmail } from "@/lib/supabase-inspections";
import { NextRequest } from "next/server";

// Built-in standard admin credentials (never granted SUPERADMIN role)
const ADMIN_USERNAME = "adminmpss";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "Admin@123";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "admin@mpss.com";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const rawIdentifier = typeof body?.email === "string" ? body.email.trim() : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!rawIdentifier || !password) {
      return Response.json(
        { success: false, message: "Email and password are required" },
        { status: 400 }
      );
    }

    // Standard admin shortcut login (strictly regular 'admin' role, never 'superadmin')
    if (rawIdentifier === ADMIN_USERNAME) {
      if (password !== ADMIN_PASSWORD) {
        return Response.json(
          { success: false, message: "Invalid credentials" },
          { status: 401 }
        );
      }
      const token = signToken("admin", 1);
      const res = Response.json(
        {
          success: true,
          message: "Login successful",
          data: {
            user: { id: "admin", name: "Administrator", email: ADMIN_EMAIL, role: "admin" },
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
    }

    const normalizedEmail = rawIdentifier.toLowerCase();

    // Case-insensitive lookup for existing DB user (with Supabase REST fallback)
    let user: any = null;
    try {
      user = await prisma.user.findFirst({
        where: {
          email: { equals: normalizedEmail, mode: "insensitive" },
        },
      });
    } catch {
      user = await sbFindUserByEmail(normalizedEmail);
    }

    if (!user) {
      return Response.json(
        { success: false, message: "Invalid credentials" },
        { status: 401 }
      );
    }

    if (!user.isActive) {
      return Response.json(
        { success: false, message: "Account is deactivated. Please contact Super Admin." },
        { status: 401 }
      );
    }

    // Keep portal sign-in restricted to Super Admin, Admin, and Inspector accounts
    if (!isStaffRole(user.role)) {
      return Response.json(
        {
          success: false,
          message:
            "Sign in is reserved for Admin and Inspector accounts. Visitors can explore the website without logging in.",
        },
        { status: 403 }
      );
    }

    // Verify password against bcrypt hash first, then Supabase Auth password grant
    let valid = false;
    let syncedSupabaseUid = user.supabaseUid || null;
    let syncedBcryptPassword: string | undefined;

    if (user.password && user.password.startsWith("$2")) {
      valid = await comparePassword(password, user.password);
    }

    if (!valid) {
      const sbAuth = await verifySupabasePasswordLogin(user.email, password);
      if (sbAuth) {
        valid = true;
        syncedSupabaseUid = sbAuth.uid;
        syncedBcryptPassword = await hashPassword(password);
      }
    }

    if (!valid) {
      return Response.json(
        { success: false, message: "Invalid credentials" },
        { status: 401 }
      );
    }

    // Update last login and sync verified Supabase credential state if applicable
    let updated: any = user;
    try {
      updated = await prisma.user.update({
        where: { id: user.id },
        data: {
          lastLogin: new Date(),
          ...(syncedSupabaseUid ? { supabaseUid: syncedSupabaseUid, emailVerified: true } : {}),
          ...(syncedBcryptPassword ? { password: syncedBcryptPassword } : {}),
        },
      });
    } catch {
      // Fallback: proceed cleanly if pooled DB write is temporarily unreachable
    }

    const token = signToken(updated.id, updated.tokenVersion);

    const res = Response.json(
      {
        success: true,
        message: "Login successful",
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
  } catch (error) {
    console.error("Login error:", error);
    return Response.json(
      { success: false, message: "Server error during login" },
      { status: 500 }
    );
  }
}
