"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Eye, EyeOff, KeyRound, Lock, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import MLogo from "@/components/ui/m-logo";
import { useUser } from "@/lib/user-context";
import { isAdminRole, isInspectorRole } from "@/lib/roles";

export default function ChangePasswordPage() {
  const router = useRouter();
  const { user, refreshUser } = useUser();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("New passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const token =
        typeof window !== "undefined" ? localStorage.getItem("auth_token") : null;
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: "include",
        body: JSON.stringify({ currentPassword, newPassword }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Could not update password.");
      }

      if (json.data?.token) {
        localStorage.setItem("auth_token", json.data.token);
      }
      if (json.data?.user) {
        localStorage.setItem("user", JSON.stringify(json.data.user));
      }

      await refreshUser();
      setSuccess("Password updated successfully! Redirecting to your dashboard...");

      const role = json.data?.user?.role || user?.role;
      const target = isAdminRole(role)
        ? "/admin"
        : isInspectorRole(role)
        ? "/inspections"
        : "/";

      setTimeout(() => {
        router.push(target);
        router.refresh();
      }, 900);
    } catch (err: any) {
      setError(err?.message || "Failed to update password.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FBF3E8] text-[#1F1F1F] flex flex-col justify-center items-center p-4 py-14">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <Link href="/" className="inline-block mb-4">
            <div className="w-14 h-14 rounded-2xl border border-[#E8DAC8] bg-white p-1.5 flex items-center justify-center mx-auto shadow-xs">
              <MLogo size={40} strokeColor="#C8452A" />
            </div>
          </Link>
          <p className="eyebrow-label mb-1">ACCOUNT SECURITY</p>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1F1F1F]">
            Update Your <span className="text-[#C8452A]">Password</span>
          </h1>
          <p className="text-xs text-[#7A746E] font-medium mt-1">
            Replace your temporary password with a permanent private password to continue.
          </p>
        </div>

        <Card className="rounded-[28px] border-[#E8DAC8] bg-white shadow-xs p-2 sm:p-4">
          <CardHeader className="space-y-1 pb-4 border-b border-[#E8DAC8]">
            <CardTitle className="text-base font-bold text-[#1F1F1F] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#C8452A]" />
              Password Change Required
            </CardTitle>
            <CardDescription className="text-xs text-[#7A746E]">
              {user?.email
                ? `Signed in as ${user.email}. Choose a new password (minimum 8 characters).`
                : "Enter your temporary password and choose a new private password."}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-6 space-y-4">
            {error && (
              <div className="p-3.5 bg-[#F7ECE9] border border-[#C8452A]/30 rounded-2xl flex items-center gap-2 text-xs text-[#C8452A] font-semibold">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {success && (
              <div className="p-3.5 bg-[#EFF3EB] border border-[#4A5B38]/30 rounded-2xl flex items-center gap-2 text-xs text-[#4A5B38] font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{success}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#1F1F1F] uppercase tracking-wider">
                  Temporary / Current Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3.5 top-3 text-[#7A746E]" />
                  <Input
                    type={showCurrent ? "text" : "password"}
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter temporary password"
                    className="pl-10 pr-10 bg-[#FBF3E8]/50 border-[#E8DAC8] rounded-full text-sm"
                  />
                  <button
                    type="button"
                    aria-label={showCurrent ? "Hide current password" : "Show current password"}
                    onClick={() => setShowCurrent((v) => !v)}
                    className="absolute right-3.5 top-2.5 text-[#7A746E] hover:text-[#1F1F1F] cursor-pointer"
                  >
                    {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#1F1F1F] uppercase tracking-wider">
                  New Private Password
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 absolute left-3.5 top-3 text-[#7A746E]" />
                  <Input
                    type={showNew ? "text" : "password"}
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="pl-10 pr-10 bg-[#FBF3E8]/50 border-[#E8DAC8] rounded-full text-sm"
                  />
                  <button
                    type="button"
                    aria-label={showNew ? "Hide new password" : "Show new password"}
                    onClick={() => setShowNew((v) => !v)}
                    className="absolute right-3.5 top-2.5 text-[#7A746E] hover:text-[#1F1F1F] cursor-pointer"
                  >
                    {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#1F1F1F] uppercase tracking-wider">
                  Confirm New Password
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 absolute left-3.5 top-3 text-[#7A746E]" />
                  <Input
                    type={showNew ? "text" : "password"}
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className="pl-10 bg-[#FBF3E8]/50 border-[#E8DAC8] rounded-full text-sm"
                  />
                </div>
              </div>

              <Button
                type="submit"
                disabled={loading}
                className="btn-pill-primary w-full py-3 shadow-sm cursor-pointer"
              >
                {loading ? "Updating Password..." : "Update Password & Continue"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
