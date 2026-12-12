/**
 * Unified Login Page (Admin & Inspector)
 * Authenticates against /api/auth/login and syncs global UserContext session state.
 */
"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, Mail, ArrowRight, AlertCircle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import MLogo from "@/components/ui/m-logo";
import { useUser } from "@/lib/user-context";
import { isAdminRole, isInspectorRole } from "@/lib/roles";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTarget = searchParams?.get("redirect") || "";
  const { setUser, refreshUser } = useUser();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: email.trim(), password }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Invalid email or password");
      }

      if (json.data?.token) {
        localStorage.setItem("auth_token", json.data.token);
      }
      if (json.data?.user) {
        localStorage.setItem("user", JSON.stringify(json.data.user));
        setUser({
          id: json.data.user.id,
          name: json.data.user.name,
          email: json.data.user.email,
          role: json.data.user.role,
          avatarUrl: null,
        });
      }

      await refreshUser();
      setSuccess(true);

      const userRole = json.data?.user?.role;
      const mustChange = Boolean(json.data?.user?.mustChangePassword);
      const fallbackRoute = mustChange
        ? "/change-password"
        : isAdminRole(userRole)
        ? "/admin"
        : isInspectorRole(userRole)
        ? "/inspections"
        : "/products";
      const safeRedirect = mustChange
        ? "/change-password"
        : redirectTarget && redirectTarget.startsWith("/")
        ? redirectTarget
        : fallbackRoute;

      setTimeout(() => {
        router.push(safeRedirect);
        router.refresh();
      }, 600);
    } catch (err: any) {
      setError(err.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FBF3E8] text-[#1F1F1F] flex flex-col justify-center items-center p-4 py-16">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <Link href="/" className="inline-block mb-4">
            <div className="w-14 h-14 rounded-2xl border border-[#E8DAC8] bg-white p-1.5 flex items-center justify-center mx-auto shadow-xs hover:border-[#C8452A] transition-colors">
              <MLogo size={40} strokeColor="#C8452A" />
            </div>
          </Link>
          <p className="eyebrow-label mb-1">AUTHORIZED ACCESS</p>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1F1F1F]">
            Sign In to <span className="text-[#C8452A]">MPSS</span>
          </h1>
          <p className="text-xs text-[#7A746E] font-medium mt-1">
            Sign in with your Admin or Inspector credentials
          </p>
        </div>

        <Card className="rounded-[28px] border-[#E8DAC8] bg-white shadow-xs p-2 sm:p-4">
          <CardHeader className="space-y-1 pb-4 border-b border-[#E8DAC8]">
            <CardTitle className="text-base font-bold text-[#1F1F1F]">Account Sign In</CardTitle>
            <CardDescription className="text-xs text-[#7A746E]">
              Enter your email and password to continue
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-6">
            {error && (
              <div className="mb-4 p-3.5 bg-[#F7ECE9] border border-[#C8452A]/30 rounded-2xl flex items-center gap-2 text-xs text-[#C8452A] font-semibold">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {success && (
              <div className="mb-4 p-3.5 bg-[#EFF3EB] border border-[#4A5B38]/30 rounded-2xl flex items-center gap-2 text-xs text-[#4A5B38] font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Sign in successful! Redirecting...</span>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#1F1F1F] uppercase tracking-wider">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3.5 top-3 text-[#7A746E]" />
                  <Input
                    type="text"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email address"
                    autoComplete="username"
                    className="pl-10 bg-[#FBF3E8]/50 border-[#E8DAC8] rounded-full text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-[#1F1F1F] uppercase tracking-wider">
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
                  <Lock className="w-4 h-4 absolute left-3.5 top-3 text-[#7A746E]" />
                  <Input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    className="pl-10 bg-[#FBF3E8]/50 border-[#E8DAC8] rounded-full text-sm"
                  />
                </div>
              </div>

              <Button
                type="submit"
                disabled={loading}
                className="btn-pill-primary w-full py-3 shadow-sm"
              >
                {loading ? "Signing In..." : "Sign In to MPSS"}
                <ArrowRight className="w-4 h-4 ml-1.5" />
              </Button>

              <div className="text-center pt-2">
                <Link
                  href="/products"
                  className="text-xs font-semibold text-[#7A746E] hover:text-[#C8452A] transition-colors"
                >
                  &larr; Continue exploring website without signing in
                </Link>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FBF3E8] flex items-center justify-center">
          <div className="w-8 h-8 border-4 border-[#C8452A] border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
