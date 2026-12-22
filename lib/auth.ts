/**
 * Authentication helpers
 * JWT token creation, verification, and request guards
 */
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { prisma, prismaOrFallback } from "@/lib/prisma";
import { NextRequest, NextResponse } from "next/server";
import {
  INSPECTOR_SESSION_COOKIE,
  createVisitorId,
  signVisitorSession,
  verifyVisitorSession,
} from "@/lib/session-token";
import { SUPERADMIN_EMAIL, isAdminRole, isStaffRole, isSuperAdminRole } from "@/lib/roles";
import { sbFindUserById } from "@/lib/supabase-inspections";

const JWT_SECRET = process.env.JWT_SECRET || "fallback-secret";
const JWT_EXPIRE = process.env.JWT_EXPIRE || "7d";
const SALT_ROUNDS = 12;

// ─── Password utilities ──────────────────────────────────

/** Hash a plain-text password */
export async function hashPassword(password: string): Promise<string> {
  const salt = await bcrypt.genSalt(SALT_ROUNDS);
  return bcrypt.hash(password, salt);
}

/** Compare a plain-text password against a hash */
export async function comparePassword(
  plain: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

// ─── JWT utilities ────────────────────────────────────────

/** Sign a JWT token for the given user id and session tokenVersion */
export function signToken(userId: string, tokenVersion = 1): string {
  return jwt.sign({ id: userId, tv: tokenVersion }, JWT_SECRET, {
    expiresIn: JWT_EXPIRE as jwt.SignOptions["expiresIn"],
  });
}

/** Verify and decode a JWT token, returns the payload or null */
export function verifyToken(token: string): { id: string; tv?: number } | null {
  try {
    return jwt.verify(token, JWT_SECRET) as { id: string; tv?: number };
  } catch {
    return null;
  }
}

// ─── Request helpers ──────────────────────────────────────

/** Read a named cookie from NextRequest or standard Request */
export function extractCookie(request: NextRequest | Request, cookieName: string): string | null {
  if ("cookies" in request && typeof (request as any).cookies?.get === "function") {
    const val = (request as NextRequest).cookies.get(cookieName)?.value;
    if (val) return val;
  }

  const cookieHeader = request.headers.get("cookie");
  if (cookieHeader) {
    const escaped = cookieName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]+)`));
    if (match) return decodeURIComponent(match[1]);
  }

  return null;
}

/** Extract the token from Authorization header, auth_token cookie or Cookie header */
export function extractToken(request: NextRequest | Request): string | null {
  const header = request.headers.get("authorization");
  if (header?.startsWith("Bearer ")) return header.slice(7);

  return extractCookie(request, "auth_token");
}

/** Get the authenticated user from a request, or null */
export async function getUserFromRequest(request: NextRequest | Request) {
  const token = extractToken(request);
  if (!token) return null;

  const payload = verifyToken(token);
  if (!payload) return null;

  // Built-in admin shortcut (matches the refer backend's admin logic)
    if (payload.id === "admin") {
    return {
      id: "admin",
      name: "Administrator",
      email: process.env.ADMIN_EMAIL || "admin@mpss.com",
      role: "admin",
      isActive: true,
      mustChangePassword: false,
    };
  }

  try {
    const user = await prismaOrFallback(
      () =>
        prisma.user.findUnique({
          where: { id: payload.id },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            isActive: true,
            tokenVersion: true,
            mustChangePassword: true,
          },
        }),
      () => sbFindUserById(payload.id)
    );

    if (!user || !user.isActive) return null;

    // Immediately invalidate stale sessions if role changed, account deactivated, or password reset
    if ((payload.tv ?? 1) !== user.tokenVersion) {
      return null;
    }

    return user;
  } catch (err) {
    console.error("getUserFromRequest error:", err);
    return null;
  }
}

export interface InspectorIdentity {
  id: string;
  name: string;
  email: string;
  role: string;
  isGuest: boolean;
}

/**
 * Resolve the inspector identity without requiring login:
 * 1. If authenticated via auth_token (registered user/admin), use that user.
 * 2. Otherwise use the signed per-device mpss_inspector_session HttpOnly cookie.
 * 3. If no valid session cookie exists yet, mint a new anonymous visitor ID and token.
 */
export async function getInspectorIdentity(
  request: NextRequest | Request
): Promise<{ user: InspectorIdentity; newSessionToken: string | null }> {
  const authUser = await getUserFromRequest(request);
  if (authUser) {
    return {
      user: {
        id: authUser.id,
        name: authUser.name || "QA Auditor",
        email: authUser.email || "",
        role: authUser.role || "inspector",
        isGuest: false,
      },
      newSessionToken: null,
    };
  }

  const sessionCookie = extractCookie(request, INSPECTOR_SESSION_COOKIE);
  const visitorId = sessionCookie ? verifyVisitorSession(sessionCookie) : null;
  if (visitorId) {
    return {
      user: {
        id: visitorId,
        name: "QA Auditor",
        email: "",
        role: "inspector",
        isGuest: true,
      },
      newSessionToken: null,
    };
  }

  const freshId = createVisitorId();
  const newSessionToken = signVisitorSession(freshId);
  return {
    user: {
      id: freshId,
      name: "QA Auditor",
      email: "",
      role: "inspector",
      isGuest: true,
    },
    newSessionToken,
  };
}

/** Attach a newly issued visitor session cookie onto a NextResponse */
export function applyVisitorSessionCookie(
  response: NextResponse,
  token: string | null
): NextResponse {
  if (token) {
    response.cookies.set(INSPECTOR_SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      secure: process.env.NODE_ENV === "production",
    });
  }
  return response;
}

/** Require an authenticated user — returns the user or a 401 Response */
export async function requireAuth(request: NextRequest | Request) {
  const user = await getUserFromRequest(request);
  if (!user) {
    return {
      user: null,
      error: Response.json(
        { success: false, message: "Authentication required" },
        {
          status: 401,
          headers: {
            "Cache-Control": "private, no-store, max-age=0, must-revalidate",
          },
        }
      ),
    };
  }
  return { user, error: null };
}

/** Require an authenticated QA Staff member (Inspector, Admin, or Super Admin) */
export async function requireStaff(request: NextRequest | Request) {
  const { user, error } = await requireAuth(request);
  if (error) return { user: null, error };

  if (user!.mustChangePassword) {
    return {
      user: null,
      error: Response.json(
        {
          success: false,
          code: "PASSWORD_CHANGE_REQUIRED",
          message: "You must update your temporary password before continuing.",
        },
        {
          status: 403,
          headers: {
            "Cache-Control": "private, no-store, max-age=0, must-revalidate",
          },
        }
      ),
    };
  }

  if (!isStaffRole(user!.role)) {
    return {
      user: null,
      error: Response.json(
        { success: false, message: "Inspector or Admin access required" },
        {
          status: 403,
          headers: {
            "Cache-Control": "private, no-store, max-age=0, must-revalidate",
          },
        }
      ),
    };
  }
  return { user: user!, error: null };
}

/** Require an Admin or Super Admin user — returns the user or a 403 Response */
export async function requireAdmin(request: NextRequest | Request) {
  const { user, error } = await requireAuth(request);
  if (error) return { user: null, error };

  if (user!.mustChangePassword) {
    return {
      user: null,
      error: Response.json(
        {
          success: false,
          code: "PASSWORD_CHANGE_REQUIRED",
          message: "You must update your temporary password before accessing admin tools.",
        },
        {
          status: 403,
          headers: {
            "Cache-Control": "private, no-store, max-age=0, must-revalidate",
          },
        }
      ),
    };
  }

  if (!isAdminRole(user!.role)) {
    return {
      user: null,
      error: Response.json(
        { success: false, message: "Admin access required" },
        {
          status: 403,
          headers: {
            "Cache-Control": "private, no-store, max-age=0, must-revalidate",
          },
        }
      ),
    };
  }
  return { user, error: null };
}

/** Require the designated SUPERADMIN account exclusively — returns user or 403 */
export async function requireSuperAdmin(request: NextRequest | Request) {
  const { user, error } = await requireAuth(request);
  if (error) return { user: null, error };

  if (user!.mustChangePassword) {
    return {
      user: null,
      error: Response.json(
        {
          success: false,
          code: "PASSWORD_CHANGE_REQUIRED",
          message: "You must update your temporary password before continuing.",
        },
        {
          status: 403,
          headers: {
            "Cache-Control": "private, no-store, max-age=0, must-revalidate",
          },
        }
      ),
    };
  }

  if (
    user!.id === "admin" ||
    !isSuperAdminRole(user!.role) ||
    (user!.email || "").trim().toLowerCase() !== SUPERADMIN_EMAIL
  ) {
    return {
      user: null,
      error: Response.json(
        { success: false, message: "Super Admin access required" },
        {
          status: 403,
          headers: {
            "Cache-Control": "private, no-store, max-age=0, must-revalidate",
          },
        }
      ),
    };
  }
  return { user, error: null };
}
