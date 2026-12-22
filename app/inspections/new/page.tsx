import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { getServerAuthUser } from "@/lib/server-auth";
import { isStaffRole } from "@/lib/roles";
import { QAStepperWizard } from "@/components/inspections/qa-stepper-wizard";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "New QA Inspection | MPSS Digitization System",
  description:
    "Mobile-first garment quality inspection web interface linked directly to Master Excel templates.",
};

export default async function NewInspectionPage() {
  const user = await getServerAuthUser();
  if (!user || !isStaffRole(user.role)) {
    redirect("/login?redirect=/inspections/new");
  }
  if (user.mustChangePassword) {
    redirect("/change-password");
  }

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FBF3E8] flex items-center justify-center">
          <div className="w-8 h-8 border-4 border-[#C8452A] border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <QAStepperWizard />
    </Suspense>
  );
}
