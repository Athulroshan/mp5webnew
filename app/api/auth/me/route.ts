/**
 * GET /api/auth/me
 * Get the current authenticated user profile
 */
import { requireAuth } from "@/lib/auth";
import { prisma, prismaOrFallback } from "@/lib/prisma";
import { sbFindUserById } from "@/lib/supabase-inspections";
import { NextRequest } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const isOptional = request.nextUrl.searchParams.get("optional") === "1";
  const { user, error } = await requireAuth(request);
  if (error) {
    if (isOptional) {
      return Response.json(
        { success: true, data: { user: null } },
        { status: 200, headers: { "Cache-Control": "private, no-store, max-age=0" } }
      );
    }
    return error;
  }

  try {
    // Built-in admin shortcut doesn't have a DB record
    if (user!.id === "admin") {
      return Response.json(
        { success: true, data: { user } },
        { headers: { "Cache-Control": "private, no-store, max-age=0" } }
      );
    }

    const fullUser = await prismaOrFallback(
      () =>
        prisma.user.findUnique({
          where: { id: user!.id },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            phone: true,
            avatar: true,
            address: true,
            isActive: true,
            emailVerified: true,
            mustChangePassword: true,
            lastLogin: true,
            createdAt: true,
          },
        }),
      () => sbFindUserById(user!.id)
    );

    return Response.json(
      { success: true, data: { user: fullUser } },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } }
    );
  } catch (error) {
    console.error("Get profile error:", error);
    return Response.json(
      { success: false, message: "Server error" },
      { status: 500, headers: { "Cache-Control": "private, no-store, max-age=0" } }
    );
  }
}
