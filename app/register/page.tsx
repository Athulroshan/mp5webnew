"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Compass, ShieldCheck } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import MLogo from "@/components/ui/m-logo";

export default function RegisterPage() {
  return (
    <div className="min-h-screen bg-[#FBF3E8] text-[#1F1F1F] flex flex-col justify-center items-center p-4 py-16">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <Link href="/" className="inline-block mb-4">
            <div className="w-14 h-14 rounded-2xl border border-[#E8DAC8] bg-white p-1.5 flex items-center justify-center mx-auto shadow-xs hover:border-[#C8452A] transition-colors">
              <MLogo size={40} strokeColor="#C8452A" />
            </div>
          </Link>
          <p className="eyebrow-label mb-1">OPEN ACCESS</p>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1F1F1F]">
            Explore <span className="text-[#C8452A]">MPSS</span> Freely
          </h1>
          <p className="text-xs text-[#7A746E] font-medium mt-1">
            No customer sign-up or login is needed to browse products, design in Custom Studio, or view services.
          </p>
        </div>

        <Card className="rounded-[28px] border-[#E8DAC8] bg-white shadow-xs p-2 sm:p-4">
          <CardHeader className="space-y-1 pb-4 border-b border-[#E8DAC8]">
            <CardTitle className="text-base font-bold text-[#1F1F1F] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#C8452A]" />
              Admin &amp; Inspector Login Only
            </CardTitle>
            <CardDescription className="text-xs text-[#7A746E]">
              Account sign-in is reserved solely for Admin and Inspector staff.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-6 space-y-3">
            <Link
              href="/products"
              className="btn-pill-primary w-full py-3 flex items-center justify-center gap-2 text-sm font-bold"
            >
              <Compass className="w-4 h-4" />
              <span>Explore Website</span>
            </Link>
            <Link
              href="/login"
              className="w-full py-2.5 rounded-full border border-[#E8DAC8] hover:border-[#C8452A] text-xs font-bold text-[#1F1F1F] flex items-center justify-center gap-1.5 transition-colors"
            >
              <span>Admin / Inspector Sign In</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
