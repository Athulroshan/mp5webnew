import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { verifyToken } from "@/lib/auth";
import { SUPERADMIN_EMAIL, isSuperAdminRole } from "@/lib/roles";
import { prisma } from "@/lib/prisma";
import UsersManager from "@/components/admin/users-manager";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get("auth_token")?.value;

  if (!token) {
    redirect("/admin/login?redirect=/admin/users");
  }

  const payload = verifyToken(token);
  if (!payload || payload.id === "admin") {
    redirect(payload?.id === "admin" ? "/admin" : "/admin/login?redirect=/admin/users");
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.id },
    select: {
      email: true,
      role: true,
      isActive: true,
      tokenVersion: true,
      mustChangePassword: true,
    },
  });

  if (!user || !user.isActive || (payload.tv ?? 1) !== user.tokenVersion) {
    redirect("/admin/login?redirect=/admin/users");
  }

  if (user.mustChangePassword) {
    redirect("/change-password");
  }

  // Strictly SUPERADMIN (admin@mpss.com) only
  if (
    !isSuperAdminRole(user.role) ||
    user.email.trim().toLowerCase() !== SUPERADMIN_EMAIL
  ) {
    redirect(user.role === "admin" ? "/admin" : "/admin/login");
  }

  return <UsersManager adminEmail={user.email} userRole={user.role} />;
}
