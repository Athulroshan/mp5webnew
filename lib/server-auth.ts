import { cookies } from "next/headers";
import { prisma, prismaOrFallback } from "@/lib/prisma";
import { verifyToken } from "@/lib/auth";
import { sbFindUserById } from "@/lib/supabase-inspections";

export interface ServerAuthUser {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  mustChangePassword: boolean;
}

/**
 * Read authenticated user from cookies() in Next.js Server Components.
 * Uses Prisma with automatic Supabase REST fallback.
 */
export async function getServerAuthUser(): Promise<ServerAuthUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get("auth_token")?.value;
  if (!token) return null;

  const payload = verifyToken(token);
  if (!payload) return null;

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

  const dbUser = await prismaOrFallback(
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

  if (!dbUser || !dbUser.isActive) return null;
  if ((payload.tv ?? 1) !== (dbUser.tokenVersion ?? 1)) return null;

  return {
    id: dbUser.id,
    name: dbUser.name || "User",
    email: dbUser.email,
    role: dbUser.role,
    isActive: Boolean(dbUser.isActive),
    mustChangePassword: Boolean(dbUser.mustChangePassword),
  };
}
