"use client";

import React from "react";
import Link from "next/link";
import {
  Activity,
  ClipboardList,
  FileCheck2,
  Inbox,
  LayoutDashboard,
  LogOut,
  RefreshCw,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { isSuperAdminRole } from "@/lib/roles";

interface AdminNavbarProps {
  activeSection:
    | "dashboard"
    | "enquiries"
    | "inspection_enquiries"
    | "monitoring"
    | "users";
  adminEmail: string;
  userRole?: string;
  onRefresh?: () => void;
  onLogout: () => void;
}

/**
 * Unified top navigation bar shown exclusively to verified ADMIN / SUPERADMIN users.
 * User Management link is rendered exclusively for the verified SUPERADMIN account.
 */
export default function AdminNavbar({
  activeSection,
  adminEmail,
  userRole = "admin",
  onRefresh,
  onLogout,
}: AdminNavbarProps) {
  const isSuperAdmin = isSuperAdminRole(userRole);

  return (
    <header className="bg-slate-900 text-white border-b border-slate-800 py-3 px-4 sm:px-6 fixed top-0 left-0 right-0 z-40 shadow-md">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
        {/* Left: Admin Brand + Primary Navigation Links */}
        <div className="flex flex-wrap items-center gap-3 sm:gap-4">
          <Link href="/admin" className="flex items-center gap-2.5 group">
            <div className="w-9 h-9 bg-emerald-500 rounded-lg flex items-center justify-center text-slate-950 font-black text-base shadow-xs">
              M
            </div>
            <div>
              <span className="text-base font-bold tracking-wide flex items-center gap-2 leading-tight">
                <span>MPSS Admin</span>
                {isSuperAdmin && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/40 text-amber-300 text-[10px] font-extrabold uppercase tracking-wider">
                    SUPERADMIN
                  </span>
                )}
              </span>
              <span className="text-xs text-slate-400 block">{adminEmail}</span>
            </div>
          </Link>

          <nav
            aria-label="Admin Navigation"
            className="flex flex-wrap items-center gap-2 sm:pl-4 sm:border-l sm:border-slate-700"
          >
            <Link href="/admin">
              <Button
                type="button"
                size="sm"
                className={`h-9 px-3.5 text-xs sm:text-sm font-semibold rounded-lg cursor-pointer transition-colors ${
                  activeSection === "dashboard"
                    ? "bg-white text-slate-900 hover:bg-slate-100 shadow-xs"
                    : "bg-slate-800 text-slate-100 hover:bg-slate-700 border border-slate-700"
                }`}
              >
                <LayoutDashboard className="w-4 h-4 mr-1.5" />
                Dashboard
              </Button>
            </Link>

            <Link href="/admin/enquiries">
              <Button
                type="button"
                size="sm"
                className={`h-9 px-3.5 text-xs sm:text-sm font-bold rounded-lg cursor-pointer shadow-xs transition-colors ${
                  activeSection === "enquiries"
                    ? "bg-[#C8452A] text-white ring-2 ring-white/80 hover:bg-[#B03820]"
                    : "bg-[#C8452A] text-white hover:bg-[#B03820]"
                }`}
              >
                <Inbox className="w-4 h-4 mr-1.5" />
                Customer Enquiries
              </Button>
            </Link>

            <Link href="/admin/inspection-enquiries">
              <Button
                type="button"
                size="sm"
                className={`h-9 px-3.5 text-xs sm:text-sm font-bold rounded-lg cursor-pointer shadow-xs transition-colors ${
                  activeSection === "inspection_enquiries"
                    ? "bg-white text-slate-900 ring-2 ring-emerald-400 hover:bg-slate-100"
                    : "bg-slate-800 text-slate-100 hover:bg-slate-700 border border-slate-700"
                }`}
              >
                <FileCheck2 className="w-4 h-4 mr-1.5 text-emerald-400" />
                Inspection Enquiry
              </Button>
            </Link>

            <Link href="/inspections">
              <Button
                type="button"
                size="sm"
                className="h-9 px-3.5 text-xs sm:text-sm font-bold rounded-lg cursor-pointer bg-slate-800 text-slate-100 hover:bg-slate-700 border border-slate-700 transition-colors"
              >
                <ClipboardList className="w-4 h-4 mr-1.5 text-sky-400" />
                QA Dashboard
              </Button>
            </Link>

            <Link href="/admin/monitoring">
              <Button
                type="button"
                size="sm"
                className={`h-9 px-3.5 text-xs sm:text-sm font-bold rounded-lg cursor-pointer shadow-xs transition-colors ${
                  activeSection === "monitoring"
                    ? "bg-emerald-500 text-slate-950 ring-2 ring-white/80 hover:bg-emerald-400"
                    : "bg-slate-800 text-emerald-300 hover:bg-slate-700 border border-emerald-500/40"
                }`}
              >
                <Activity className="w-4 h-4 mr-1.5" />
                Inspection Monitoring
              </Button>
            </Link>

            {isSuperAdmin && (
              <Link href="/admin/users">
                <Button
                  type="button"
                  size="sm"
                  className={`h-9 px-3.5 text-xs sm:text-sm font-bold rounded-lg cursor-pointer shadow-xs transition-colors ${
                    activeSection === "users"
                      ? "bg-amber-400 text-slate-950 ring-2 ring-white/80 hover:bg-amber-300"
                      : "bg-slate-800 text-amber-300 hover:bg-slate-700 border border-amber-400/40"
                  }`}
                >
                  <Users className="w-4 h-4 mr-1.5" />
                  User Management
                </Button>
              </Link>
            )}
          </nav>
        </div>

        {/* Right: Quick Actions */}
        <div className="flex items-center gap-2">
          {onRefresh && (
            <Button
              type="button"
              onClick={onRefresh}
              size="sm"
              className="h-9 px-3 bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 text-xs sm:text-sm cursor-pointer"
            >
              <RefreshCw className="w-4 h-4 mr-1.5" />
              Refresh
            </Button>
          )}

          <Button
            type="button"
            onClick={onLogout}
            variant="destructive"
            size="sm"
            className="h-9 px-3.5 bg-red-600 hover:bg-red-700 text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </Button>
        </div>
      </div>
    </header>
  );
}
