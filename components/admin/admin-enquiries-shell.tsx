"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import AdminNavbar from "@/components/admin/admin-navbar";
import EnquiriesManager from "@/components/admin/enquiries-manager";

export default function AdminEnquiriesShell({
  adminEmail,
  userRole = "admin",
}: {
  adminEmail: string;
  userRole?: string;
}) {
  const router = useRouter();

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    localStorage.removeItem("auth_token");
    localStorage.removeItem("user");
    router.push("/admin/login");
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col pt-24 sm:pt-20">
      <AdminNavbar
        activeSection="enquiries"
        adminEmail={adminEmail}
        userRole={userRole}
        onLogout={handleLogout}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-2xs">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              Customer Enquiries
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              View customer T-shirt requests, check design pictures, update progress status, and save staff notes.
            </p>
          </div>
          <Link href="/admin" className="shrink-0">
            <Button
              type="button"
              variant="outline"
              className="h-10 px-4 text-sm font-semibold border-slate-300 text-slate-800 hover:bg-slate-100 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Dashboard
            </Button>
          </Link>
        </div>

        <EnquiriesManager />
      </main>
    </div>
  );
}
