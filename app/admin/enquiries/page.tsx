import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { verifyToken } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import AdminEnquiriesShell from "@/components/admin/admin-enquiries-shell";

export const dynamic = "force-dynamic";

export default async function AdminEnquiriesPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get("auth_token")?.value;

  if (!token) {
    redirect("/admin/login?redirect=/admin/enquiries");
  }

  const payload = verifyToken(token);
  if (!payload) {
    redirect("/admin/login?redirect=/admin/enquiries");
  }

  let adminEmail = process.env.ADMIN_EMAIL || "admin@mpss.com";

  if (payload.id !== "admin") {
    const user = await prisma.user.findUnique({
      where: { id: payload.id },
      select: { email: true, role: true, isActive: true },
    });
    if (!user || !user.isActive || user.role !== "admin") {
      redirect("/admin/login?redirect=/admin/enquiries");
    }
    adminEmail = user.email;
  }

  return <AdminEnquiriesShell adminEmail={adminEmail} />;
}
