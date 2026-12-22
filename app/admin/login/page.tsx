"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, Lock, Mail, ArrowRight, AlertCircle, LayoutDashboard, Inbox, Activity, FileCheck2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useUser } from "@/lib/user-context";
import { isAdminRole } from "@/lib/roles";
import Link from "next/link";

export default function AdminLoginPage() {
  const router = useRouter();
  const { refreshUser } = useUser();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [destination, setDestination] = useState<string>("/admin");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (typeof window !== "undefined") {
      const param = new URLSearchParams(window.location.search).get("redirect") || "";
      if (
        param.startsWith("/admin/enquiries") ||
        param.startsWith("/admin/users") ||
        param.startsWith("/admin/monitoring") ||
        param.startsWith("/admin/inspection-enquiries") ||
        param.startsWith("/inspections")
      ) {
        setDestination(param);
      }
    }
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email, password }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Invalid login credentials");
      }

      if (!isAdminRole(json.data?.user?.role)) {
        throw new Error("Access denied: You do not have admin permissions.");
      }

      // Store token locally and redirect
      if (json.data?.token) {
        localStorage.setItem("auth_token", json.data.token);
        localStorage.setItem("user", JSON.stringify(json.data.user));
      }

      await refreshUser();
      router.push(json.data?.user?.mustChangePassword ? "/change-password" : destination);
      router.refresh();
    } catch (err: any) {
      setError(err.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="mx-auto w-14 h-14 bg-slate-900 rounded-2xl flex items-center justify-center shadow-lg text-white mb-4">
            <ShieldCheck className="w-8 h-8 text-emerald-400" />
          </div>
          <h1 className="text-2xl tracking-tight text-slate-900">MPSS Admin Portal</h1>
          <p className="text-sm text-slate-500 mt-1">Sign in to manage products, orders & view analytics</p>
        </div>

        <Card className="shadow-xl border-slate-200">
          <CardHeader className="space-y-1 pb-4 border-b border-slate-100">
            <CardTitle className="text-lg">Admin Authentication</CardTitle>
            <CardDescription>Enter your administrator credentials below</CardDescription>
          </CardHeader>
          <CardContent className="pt-6">
            {error && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2 text-sm text-red-600">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs text-slate-700 uppercase tracking-wider">
                  Email / Username
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                  <Input
                    type="text"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter admin email or username"
                    className="pl-9"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs text-slate-700 uppercase tracking-wider">
                    Password
                  </label>
                  <Link
                    href="/forgot-password"
                    className="text-xs font-semibold text-[#C8452A] hover:underline"
                  >
                    Forgot Password?
                  </Link>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                  <Input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="pl-9"
                  />
                </div>
              </div>

              {/* Destination Preference */}
              <div className="space-y-2 pt-1">
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                  Open After Sign In
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setDestination("/admin")}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                      destination === "/admin"
                        ? "bg-slate-900 text-white border-slate-900 shadow-xs"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    <LayoutDashboard className="w-4 h-4 shrink-0" />
                    <span>Dashboard</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDestination("/admin/enquiries")}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                      destination === "/admin/enquiries"
                        ? "bg-[#C8452A] text-white border-[#C8452A] shadow-xs"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    <Inbox className="w-4 h-4 shrink-0" />
                    <span>Customer Enquiries</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDestination("/admin/inspection-enquiries")}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                      destination === "/admin/inspection-enquiries"
                        ? "bg-slate-900 text-white border-slate-900 shadow-xs"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    <FileCheck2 className="w-4 h-4 shrink-0" />
                    <span>Inspection Enquiry</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDestination("/admin/monitoring")}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                      destination === "/admin/monitoring"
                        ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    <Activity className="w-4 h-4 shrink-0" />
                    <span>Monitoring</span>
                  </button>
                </div>
              </div>

              <Button
                type="submit"
                disabled={loading}
                className="w-full bg-slate-900 hover:bg-slate-800 text-white font-medium py-2.5 rounded-lg flex items-center justify-center gap-2 shadow-md transition-all"
              >
                {loading ? "Authenticating..." : "Sign In to Admin"}
                <ArrowRight className="w-4 h-4" />
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
