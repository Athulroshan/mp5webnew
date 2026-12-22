import { redirect } from "next/navigation";
import { getServerAuthUser } from "@/lib/server-auth";
import { isAdminRole } from "@/lib/roles";
import InspectionMonitoringDashboard from "@/components/admin/inspection-monitoring-dashboard";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Inspection Monitoring | MPSS Admin",
};

export default async function AdminMonitoringPage() {
  const user = await getServerAuthUser();

  if (!user || !isAdminRole(user.role)) {
    redirect("/admin/login?redirect=/admin/monitoring");
  }

  if (user.mustChangePassword) {
    redirect("/change-password");
  }

  return (
    <InspectionMonitoringDashboard
      adminEmail={user.email}
      userRole={user.role}
    />
  );
}
