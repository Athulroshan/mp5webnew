import { redirect } from "next/navigation";
import { getServerAuthUser } from "@/lib/server-auth";
import { isAdminRole } from "@/lib/roles";
import InspectionEnquiriesManager from "@/components/admin/inspection-enquiries-manager";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Inspection Enquiries | MPSS Admin",
};

export default async function AdminInspectionEnquiriesPage() {
  const user = await getServerAuthUser();

  if (!user || !isAdminRole(user.role)) {
    redirect("/admin/login?redirect=/admin/inspection-enquiries");
  }

  if (user.mustChangePassword) {
    redirect("/change-password");
  }

  return (
    <InspectionEnquiriesManager
      adminEmail={user.email}
      userRole={user.role}
    />
  );
}
