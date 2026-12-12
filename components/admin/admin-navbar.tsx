"use client";

import React from "react";
import Link from "next/link";
import { Inbox, LayoutDashboard, LogOut, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

interface AdminNavbarProps {
  activeSection: "dashboard" | "enquiries";
  adminEmail: string;
  onRefresh?: () => void;
  onLogout: () => void;
}

/**
 * Unified top navigation bar shown exclusively to verified ADMIN users
 * across all Admin pages (/admin and /admin/enquiries).
 */
export default function AdminNavbar({
  activeSection,
  adminEmail,
  onRefresh,
  onLogout,
}: AdminNavbarProps) {
  return (
    <header className="bg-slate-900 text-white border-b border-slate-800 py-3 px-4 sm:px-6 fixed top-0 left-0 right-0 z-40 shadow-md">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
        {/* Left: Admin Brand + Primary Navigation Links */}
        <div className="flex flex-wrap items-center gap-3 sm:gap-5">
          <Link href="/admin" className="flex items-center gap-2.5 group">
            <div className="w-9 h-9 bg-emerald-500 rounded-lg flex items-center justify-center text-slate-950 font-black text-base shadow-xs">
              M
            </div>
            <div>
              <span className="text-base font-bold tracking-wide block leading-tight">
                MPSS Admin
              </span>
              <span className="text-xs text-slate-400 block">{adminEmail}</span>
            </div>
          </Link>

          <nav
            aria-label="Admin Navigation"
            className="flex items-center gap-2 sm:pl-4 sm:border-l sm:border-slate-700"
          >
            <Link href="/admin">
              <Button
                type="button"
                size="sm"
                className={`h-10 px-4 text-sm font-semibold rounded-lg cursor-pointer transition-colors ${
                  activeSection === "dashboard"
                    ? "bg-white text-slate-900 hover:bg-slate-100 shadow-xs"
                    : "bg-slate-800 text-slate-100 hover:bg-slate-700 border border-slate-700"
                }`}
              >
                <LayoutDashboard className="w-4 h-4 mr-2" />
                Dashboard
              </Button>
            </Link>

            <Link href="/admin/enquiries">
              <Button
                type="button"
                size="sm"
                className={`h-10 px-4 text-sm font-bold rounded-lg cursor-pointer shadow-xs transition-colors ${
                  activeSection === "enquiries"
                    ? "bg-[#C8452A] text-white ring-2 ring-white/80 hover:bg-[#B03820]"
                    : "bg-[#C8452A] text-white hover:bg-[#B03820]"
                }`}
              >
                <Inbox className="w-4 h-4 mr-2" />
                Customer Enquiries
              </Button>
            </Link>
          </nav>
        </div>

        {/* Right: Quick Actions */}
        <div className="flex items-center gap-2.5">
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
