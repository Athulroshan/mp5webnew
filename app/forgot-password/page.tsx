"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, AlertCircle, Mail, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import MLogo from "@/components/ui/m-logo";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");

    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Unable to send password recovery email.");
      }
      setMessage(
        json.message ||
          "If an active Admin or Inspector account matches this email, recovery instructions have been sent."
      );
    } catch (err: any) {
      setError(err?.message || "Something went wrong. Please try again.");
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
          <p className="eyebrow-label mb-1">ACCOUNT RECOVERY</p>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1F1F1F]">
            Reset Your <span className="text-[#C8452A]">Password</span>
          </h1>
          <p className="text-xs text-[#7A746E] font-medium mt-1">
            Available for Super Admin, Admin &amp; Inspector accounts
          </p>
        </div>

        <Card className="rounded-[28px] border-[#E8DAC8] bg-white shadow-xs p-2 sm:p-4">
          <CardHeader className="space-y-1 pb-4 border-b border-[#E8DAC8]">
            <CardTitle className="text-base font-bold text-[#1F1F1F]">
              Forgot Password
            </CardTitle>
            <CardDescription className="text-xs text-[#7A746E]">
              Enter your registered email address to receive password setup / reset instructions.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-6 space-y-4">
            {error && (
              <div className="p-3.5 bg-[#F7ECE9] border border-[#C8452A]/30 rounded-2xl flex items-center gap-2 text-xs text-[#C8452A] font-semibold">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {message && (
              <div className="p-3.5 bg-[#EFF3EB] border border-[#4A5B38]/30 rounded-2xl flex items-center gap-2 text-xs text-[#4A5B38] font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{message}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#1F1F1F] uppercase tracking-wider">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3.5 top-3 text-[#7A746E]" />
                  <Input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your registered email"
                    className="pl-10 bg-[#FBF3E8]/50 border-[#E8DAC8] rounded-full text-sm"
                  />
                </div>
              </div>

              <Button
                type="submit"
                disabled={loading}
                className="btn-pill-primary w-full py-3 shadow-sm"
              >
                <Send className="w-4 h-4 mr-1.5" />
                {loading ? "Sending..." : "Send Reset Link"}
              </Button>
            </form>

            <div className="text-center pt-2">
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7A746E] hover:text-[#C8452A] transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Sign In
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
