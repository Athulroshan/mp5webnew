import React from "react";
import { notFound, redirect } from "next/navigation";
import { getServerAuthUser } from "@/lib/server-auth";
import { isAdminRole, isStaffRole } from "@/lib/roles";
import { findInspectionByIdWithFallback } from "@/lib/inspection-service";
import { canAccessInspectionRecord } from "@/lib/inspection-workflow";
import InspectionPreviewClient from "@/components/inspections/inspection-preview-client";

export const dynamic = "force-dynamic";

export default async function InspectionPreviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await getServerAuthUser();

  if (!user || !isStaffRole(user.role)) {
    redirect(`/login?redirect=${encodeURIComponent(`/inspections/${id}/preview`)}`);
  }

  if (user.mustChangePassword) {
    redirect("/change-password");
  }

  const inspection = await findInspectionByIdWithFallback(id);
  if (!inspection) {
    notFound();
  }

  if (!canAccessInspectionRecord(inspection, user)) {
    redirect("/inspections");
  }

  return <InspectionPreviewClient id={id} isAdmin={isAdminRole(user.role)} />;
}
