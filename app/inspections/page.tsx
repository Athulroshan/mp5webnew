import React from "react";
import { redirect } from "next/navigation";
import { getServerAuthUser } from "@/lib/server-auth";
import { isStaffRole } from "@/lib/roles";
import InspectionsDashboard from "@/components/inspections/inspections-dashboard";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "QA Dashboard | Inspection Reports & Workflow",
};

export default async function InspectionsPage() {
  const user = await getServerAuthUser();

  if (!user || !isStaffRole(user.role)) {
    redirect("/login?redirect=/inspections");
  }

  if (user.mustChangePassword) {
    redirect("/change-password");
  }

  return (
    <InspectionsDashboard
      currentUser={{
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      }}
    />
  );
}
