import React from "react";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { getServerAuthUser } from "@/lib/server-auth";
import { isAdminRole, isStaffRole } from "@/lib/roles";
import { findInspectionByIdWithFallback } from "@/lib/inspection-service";
import { canAccessInspectionRecord } from "@/lib/inspection-workflow";
import { QAStepperWizard } from "@/components/inspections/qa-stepper-wizard";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Inspection Workspace | MPSS Digitization System",
};

export default async function EditInspectionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await getServerAuthUser();

  if (!user || !isStaffRole(user.role)) {
    redirect(`/login?redirect=${encodeURIComponent(`/inspections/${id}`)}`);
  }

  if (user.mustChangePassword) {
    redirect("/change-password");
  }

  const inspection = await findInspectionByIdWithFallback(id);
  if (!inspection) {
    notFound();
  }

  if (!canAccessInspectionRecord(inspection, user)) {
    return (
      <div className="min-h-screen bg-[#FBF3E8] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl p-8 border border-[#E8DAC8] shadow-sm text-center">
          <h2 className="text-xl font-bold text-[#1F1F1F] mb-2">Access Denied</h2>
          <p className="text-sm text-[#5C5650] mb-6">
            This inspection is assigned to another inspector. You do not have permission to view or edit it.
          </p>
          <Link
            href="/inspections"
            className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-[#C8452A] text-white font-semibold text-sm hover:bg-[#B03820] transition-colors shadow-sm"
          >
            Back to QA Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const formattedMeasurements = (inspection.measurements || []).map((m: any) => ({
    ...m,
    actualValues:
      typeof m.actualValues === "string"
        ? JSON.parse(m.actualValues || "[]")
        : m.actualValues || [],
  }));

  const isReadOnly =
    inspection.status === "COMPLETED" ||
    (!isAdminRole(user.role) &&
      inspection.userId !== user.id &&
      inspection.assignedInspectorId !== user.id);

  const initialData = {
    ...inspection,
    isReadOnly,
    measurements: formattedMeasurements,
  };

  return <QAStepperWizard initialData={initialData} />;
}
