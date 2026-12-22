"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Factory,
  FileCheck2,
  Mail,
  MapPin,
  Phone,
  Send,
  ShieldCheck,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useUser } from "@/lib/user-context";
import { isAdminRole } from "@/lib/roles";

const INSPECTION_TYPES = [
  "Pre-Production Inspection (PPI)",
  "During Production Inspection (DPI / Inline)",
  "Pre-Shipment Inspection (AQL 2.5)",
  "Container Loading Supervision (CLS)",
  "Factory Quality & Compliance Audit",
];

export default function InspectionEnquiryPage() {
  const { user } = useUser();
  const isAdmin = isAdminRole(user?.role);

  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    companyName: "",
    factoryName: "",
    factoryLocation: "",
    inspectionType: INSPECTION_TYPES[2],
    productType: "",
    poNumber: "",
    orderQuantity: "",
    preferredDate: "",
    notes: "",
    website: "",
  });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError("");

    try {
      const res = await fetch("/api/inspection-enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Could not submit inspection enquiry.");
      }

      setSubmittedRef(json.enquiryRef || "INQ-SUBMITTED");
      setForm({
        name: "",
        email: "",
        phone: "",
        companyName: "",
        factoryName: "",
        factoryLocation: "",
        inspectionType: INSPECTION_TYPES[2],
        productType: "",
        poNumber: "",
        orderQuantity: "",
        preferredDate: "",
        notes: "",
        website: "",
      });
    } catch (err: any) {
      setError(err?.message || "Submission failed. Please retry.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FBF3E8] text-[#1F1F1F] py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-8">
        {isAdmin && (
          <div className="bg-[#1F1F1F] text-white rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-3">
              <FileCheck2 className="w-5 h-5 text-emerald-400 shrink-0" />
              <p className="text-xs sm:text-sm font-semibold">
                Signed in as Admin: manage incoming enquiries &amp; assign them to QA Inspectors.
              </p>
            </div>
            <Link
              href="/admin/inspection-enquiries"
              className="px-4 py-2 rounded-full bg-[#C8452A] hover:bg-[#B03820] text-white text-xs font-bold text-center shrink-0 transition-colors"
            >
              Open Incoming Enquiries Console →
            </Link>
          </div>
        )}

        {/* Header */}
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <p className="eyebrow-label inline-flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-[#C8452A]" />
            QUALITY INSPECTION REQUEST
          </p>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[#1F1F1F]">
            Book a Factory <span className="text-[#C8452A]">Quality Inspection</span>
          </h1>
          <p className="text-sm sm:text-base text-[#4A4540] leading-relaxed">
            Submit your PO, garment, and factory details below. Our Tirupur QA coordinator will schedule an inspector and share confirmation without requiring a staff login.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Form Card */}
          <div className="lg:col-span-8 bg-[#FFFDF9] border border-[#E8DAC8] rounded-[28px] p-6 sm:p-8 shadow-xs">
            {submittedRef ? (
              <div className="py-10 text-center space-y-4">
                <div className="w-16 h-16 rounded-full bg-[#EFF3EB] text-[#4A5B38] flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-9 h-9" />
                </div>
                <h2 className="text-2xl font-extrabold text-[#1F1F1F]">
                  Inspection Enquiry Received
                </h2>
                <p className="text-sm text-[#4A4540] max-w-md mx-auto leading-relaxed">
                  Thank you. Your inspection request has been logged under reference{" "}
                  <strong className="font-mono text-[#C8452A]">{submittedRef}</strong>. Our QA coordinator will review the factory details and assign an inspector shortly.
                </p>
                <div className="pt-3 flex flex-wrap justify-center gap-3">
                  <Button
                    type="button"
                    onClick={() => setSubmittedRef(null)}
                    className="btn-pill-primary px-6 py-2.5 text-xs font-bold cursor-pointer"
                  >
                    Submit Another Enquiry
                  </Button>
                  <Link
                    href="/services"
                    className="btn-pill-secondary px-6 py-2.5 text-xs font-bold"
                  >
                    Back to Services
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                {/* Honeypot */}
                <input
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={form.website}
                  onChange={(e) => setForm({ ...form, website: e.target.value })}
                  className="hidden"
                  aria-hidden="true"
                />

                {error && (
                  <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-700 font-semibold">
                    {error}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-[#1F1F1F] flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-[#C8452A]" />
                      Full Name <span className="text-[#C8452A]">*</span>
                    </label>
                    <Input
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="Enter your full name"
                      className="h-11 rounded-2xl border-[#E8DAC8] bg-white"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-[#1F1F1F] flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-[#C8452A]" />
                      Business Email <span className="text-[#C8452A]">*</span>
                    </label>
                    <Input
                      type="email"
                      required
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      placeholder="Enter your email address"
                      className="h-11 rounded-2xl border-[#E8DAC8] bg-white"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-[#1F1F1F] flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-[#C8452A]" />
                      Phone / WhatsApp <span className="text-[#C8452A]">*</span>
                    </label>
                    <Input
                      required
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      placeholder="Enter contact phone number"
                      className="h-11 rounded-2xl border-[#E8DAC8] bg-white"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-[#1F1F1F] flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-[#C8452A]" />
                      Company / Buyer Brand
                    </label>
                    <Input
                      value={form.companyName}
                      onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                      placeholder="Company or buying house name"
                      className="h-11 rounded-2xl border-[#E8DAC8] bg-white"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-[#1F1F1F] flex items-center gap-1.5">
                      <Factory className="w-3.5 h-3.5 text-[#C8452A]" />
                      Factory Name <span className="text-[#C8452A]">*</span>
                    </label>
                    <Input
                      required
                      value={form.factoryName}
                      onChange={(e) => setForm({ ...form, factoryName: e.target.value })}
                      placeholder="Supplier / factory unit name"
                      className="h-11 rounded-2xl border-[#E8DAC8] bg-white"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-[#1F1F1F] flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#C8452A]" />
                      Factory City / Location
                    </label>
                    <Input
                      value={form.factoryLocation}
                      onChange={(e) =>
                        setForm({ ...form, factoryLocation: e.target.value })
                      }
                      placeholder="e.g. Tirupur, Coimbatore, Karur"
                      className="h-11 rounded-2xl border-[#E8DAC8] bg-white"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-[#1F1F1F]">
                      Inspection Type <span className="text-[#C8452A]">*</span>
                    </label>
                    <select
                      value={form.inspectionType}
                      onChange={(e) =>
                        setForm({ ...form, inspectionType: e.target.value })
                      }
                      className="w-full h-11 px-3.5 rounded-2xl border border-[#E8DAC8] bg-white text-sm text-[#1F1F1F] font-medium focus:outline-none focus:ring-2 focus:ring-[#C8452A]"
                    >
                      {INSPECTION_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-[#1F1F1F] flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[#C8452A]" />
                      Preferred Inspection Date
                    </label>
                    <Input
                      type="date"
                      value={form.preferredDate}
                      onChange={(e) =>
                        setForm({ ...form, preferredDate: e.target.value })
                      }
                      className="h-11 rounded-2xl border-[#E8DAC8] bg-white"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-[#1F1F1F]">
                      PO Number (Optional)
                    </label>
                    <Input
                      value={form.poNumber}
                      onChange={(e) => setForm({ ...form, poNumber: e.target.value })}
                      placeholder="e.g. PO-2026-104"
                      className="h-11 rounded-2xl border-[#E8DAC8] bg-white"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-[#1F1F1F]">
                      Order Quantity (pcs)
                    </label>
                    <Input
                      value={form.orderQuantity}
                      onChange={(e) =>
                        setForm({ ...form, orderQuantity: e.target.value })
                      }
                      placeholder="e.g. 2500"
                      className="h-11 rounded-2xl border-[#E8DAC8] bg-white"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[#1F1F1F]">
                    Product Category &amp; Inspection Scope <span className="text-[#C8452A]">*</span>
                  </label>
                  <Textarea
                    required
                    rows={4}
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    placeholder="Describe garment styles, AQL level, measurement checks, carton audit, or special buyer instructions..."
                    className="rounded-2xl border-[#E8DAC8] bg-white"
                  />
                </div>

                <Button
                  type="submit"
                  disabled={submitting}
                  className="btn-pill-primary w-full sm:w-auto px-8 py-3 h-12 text-sm font-bold cursor-pointer flex items-center justify-center gap-2"
                >
                  <Send className="w-4 h-4" />
                  <span>{submitting ? "Submitting Enquiry..." : "Submit Inspection Enquiry"}</span>
                </Button>
              </form>
            )}
          </div>

          {/* Info Sidebar */}
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-white border border-[#E8DAC8] rounded-[24px] p-6 shadow-xs space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-[#EFF3EB] text-[#4A5B38] flex items-center justify-center">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h2 className="text-base font-extrabold text-[#1F1F1F]">
                Standard AQL 2.5 Audit Coverage
              </h2>
              <ul className="space-y-2 text-xs text-[#4A4540] leading-relaxed">
                <li>• Raw material, GSM, shade &amp; shrinkage checks</li>
                <li>• Measurement spec tolerance &amp; workmanship audit</li>
                <li>• 22-checkpoint factory &amp; carton label compliance</li>
                <li>• 19-sheet Master Excel report with timestamped photos</li>
              </ul>
            </div>

            <div className="bg-[#F3E6D3]/60 border border-[#E8DAC8] rounded-[24px] p-6 space-y-2.5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#5C5650]">
                Direct QA Coordinator
              </p>
              <p className="text-sm font-bold text-[#1F1F1F]">+91 8921647436</p>
              <p className="text-xs text-[#4A4540]">mpssrpg@gmail.com • Tirupur, India</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
