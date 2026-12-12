"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, LogOut, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import EnquiriesManager from "@/components/admin/enquiries-manager";

export default function AdminEnquiriesShell({ adminEmail }: { adminEmail: string }) {
  const router = useRouter();

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    localStorage.removeItem("auth_token");
    localStorage.removeItem("user");
    router.push("/admin/login");
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col pt-20">
      <header className="bg-slate-900 text-white border-b border-slate-800 py-3.5 px-6 fixed top-0 left-0 right-0 z-40 flex flex-wrap justify-between items-center gap-3 shadow-md">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-[#C8452A] rounded-lg flex items-center justify-center text-white">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-wide">
              MPSS Admin &bull; Enquiries Console
            </h1>
            <p className="text-[11px] text-slate-400">
              Authenticated Administrator: {adminEmail}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Link href="/admin">
            <Button
              variant="outline"
              size="sm"
              className="border-slate-700 text-slate-200 hover:bg-slate-800 hover:text-white text-xs"
            >
              <ArrowLeft className="w-3.5 h-3.5 mr-1.5" />
              Admin Dashboard
            </Button>
          </Link>

          <Button
            onClick={handleLogout}
            variant="destructive"
            size="sm"
            className="bg-red-600 hover:bg-red-700 text-white flex items-center gap-1.5 text-xs"
          >
            <LogOut className="w-3.5 h-3.5" />
            Logout
          </Button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">
        <EnquiriesManager />
      </main>
    </div>
  );
}
