"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  Eye,
  Factory,
  FileCheck2,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  Search,
  UserCheck,
} from "lucide-react";
import AdminNavbar from "@/components/admin/admin-navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { INSPECTION_ENQUIRY_STATUSES } from "@/lib/inspection-workflow";

const STATUS_BADGE: Record<string, string> = {
  NEW: "bg-sky-100 text-sky-900 border-sky-300",
  "UNDER REVIEW": "bg-amber-100 text-amber-900 border-amber-300",
  ASSIGNED: "bg-indigo-100 text-indigo-900 border-indigo-300",
  COMPLETED: "bg-emerald-100 text-emerald-900 border-emerald-300",
  CLOSED: "bg-slate-200 text-slate-800 border-slate-300",
};

function formatDate(val?: string | null) {
  if (!val) return "—";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Kolkata",
    }).format(new Date(val));
  } catch {
    return String(val);
  }
}

export default function InspectionEnquiriesManager({
  adminEmail,
  userRole,
}: {
  adminEmail: string;
  userRole: string;
}) {
  const router = useRouter();
  const [enquiries, setEnquiries] = useState<any[]>([]);
  const [inspectors, setInspectors] = useState<
    Array<{ id: string; name: string; email: string }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedEnquiry, setSelectedEnquiry] = useState<any | null>(null);
  const [selectedInspectorId, setSelectedInspectorId] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);

  const getAuthHeaders = (): Record<string, string> => {
    if (typeof window === "undefined") return {};
    const token = localStorage.getItem("auth_token");
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    localStorage.removeItem("auth_token");
    localStorage.removeItem("user");
    router.push("/admin/login");
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/inspection-enquiries", {
        headers: getAuthHeaders(),
        credentials: "include",
        cache: "no-store",
      });
      if (res.status === 401 || res.status === 403) {
        router.push("/admin/login?redirect=/admin/inspection-enquiries");
        return;
      }
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Could not load inspection enquiries");
      }
      setEnquiries(json.enquiries || []);
      setInspectors(json.inspectors || []);
    } catch (err: any) {
      setError(err?.message || "Failed to load inspection enquiries.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleStatusChange = async (id: string, nextStatus: string) => {
    setSavingId(id);
    setNotice(null);
    try {
      const res = await fetch(`/api/inspection-enquiries/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        credentials: "include",
        cache: "no-store",
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to update enquiry status");
      }
      setNotice(`Enquiry status updated to ${nextStatus}.`);
      await fetchData();
      if (selectedEnquiry?.id === id) {
        setSelectedEnquiry(json.enquiry);
      }
    } catch (err: any) {
      setError(err?.message || "Status update failed");
    } finally {
      setSavingId(null);
    }
  };

  const handleAssignToInspector = async (enquiryId: string, inspectorId: string) => {
    if (!inspectorId) {
      setError("Please select an active QA Inspector first.");
      return;
    }
    setSavingId(enquiryId);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/inspection-enquiries/${enquiryId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        credentials: "include",
        cache: "no-store",
        body: JSON.stringify({
          assignedInspectorId: inspectorId,
          createInspection: true,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to assign inspector");
      }
      setNotice(
        json.inspection
          ? `Assigned to ${json.enquiry.assignedInspectorName} and created inspection ${json.inspection.inspectionNumber} (NOT STARTED).`
          : `Assigned enquiry to ${json.enquiry.assignedInspectorName}.`
      );
      await fetchData();
      if (selectedEnquiry?.id === enquiryId) {
        setSelectedEnquiry({
          ...json.enquiry,
          convertedInspectionStatus:
            json.inspection?.status || selectedEnquiry?.convertedInspectionStatus,
        });
      }
    } catch (err: any) {
      setError(err?.message || "Assignment failed");
    } finally {
      setSavingId(null);
    }
  };

  const filtered = enquiries.filter((item) => {
    if (statusFilter !== "all" && item.status !== statusFilter) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      item.enquiryRef?.toLowerCase().includes(q) ||
      item.name?.toLowerCase().includes(q) ||
      item.email?.toLowerCase().includes(q) ||
      item.companyName?.toLowerCase().includes(q) ||
      item.factoryName?.toLowerCase().includes(q) ||
      item.convertedInspectionNumber?.toLowerCase().includes(q)
    );
  });

  const stats = {
    total: enquiries.length,
    unassigned: enquiries.filter((e) => !e.convertedInspectionId).length,
    converted: enquiries.filter((e) => Boolean(e.convertedInspectionId)).length,
    newCount: enquiries.filter((e) => e.status === "NEW").length,
  };

  return (
    <div className="min-h-screen bg-[#FAF6F0] flex flex-col pt-28 sm:pt-24">
      <AdminNavbar
        activeSection="inspection_enquiries"
        adminEmail={adminEmail}
        userRole={userRole}
        onRefresh={fetchData}
        onLogout={handleLogout}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        <div className="bg-white border border-[#E6D6BD] rounded-2xl p-5 sm:p-6 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#C8452A]">
              ADMIN &amp; SUPER ADMIN CONSOLE
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1F1F1F] mt-1">
              Incoming Inspection Enquiries
            </h1>
            <p className="text-sm text-[#5C5650] mt-1">
              Separate from QA Inspection Reports. Review factory requests, track status, and convert/assign directly to a QA Inspector.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link href="/inspection-enquiry">
              <Button variant="outline" className="h-10 text-xs font-bold cursor-pointer">
                <ExternalLink className="w-4 h-4 mr-1.5" />
                Public Enquiry Form
              </Button>
            </Link>
            <Link href="/admin/monitoring">
              <Button className="h-10 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer">
                Open Monitoring Dashboard
              </Button>
            </Link>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white p-4 rounded-2xl border border-[#E6D6BD]">
            <p className="text-xs font-bold text-[#5C5650]">Total Inspection Enquiries</p>
            <p className="text-2xl font-black text-[#1F1F1F] mt-1">{stats.total}</p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-[#E6D6BD]">
            <p className="text-xs font-bold text-sky-800">New Requests</p>
            <p className="text-2xl font-black text-sky-900 mt-1">{stats.newCount}</p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-[#E6D6BD]">
            <p className="text-xs font-bold text-amber-800">Pending Assignment</p>
            <p className="text-2xl font-black text-amber-900 mt-1">{stats.unassigned}</p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-[#E6D6BD]">
            <p className="text-xs font-bold text-emerald-800">Converted to Inspection</p>
            <p className="text-2xl font-black text-emerald-900 mt-1">{stats.converted}</p>
          </div>
        </div>

        {notice && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}
        {error && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 font-semibold">
            {error}
          </div>
        )}

        <Card className="border-[#E6D6BD] shadow-xs">
          <CardHeader className="border-b border-slate-100 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-lg font-extrabold">
                  Inspection Enquiry Queue ({filtered.length})
                </CardTitle>
                <CardDescription>
                  Assign an enquiry to an Inspector to create a linked NOT STARTED inspection record.
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={fetchData}
                className="h-9 px-4 text-xs font-bold cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
                Refresh
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="relative sm:col-span-8">
                <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                <Input
                  placeholder="Search reference, customer, company, factory, or linked inspection ID..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 h-10 text-sm"
                />
              </div>
              <div className="sm:col-span-4">
                <select
                  aria-label="Filter enquiry status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full h-10 px-3 rounded-md border border-slate-200 bg-white text-sm font-semibold"
                >
                  <option value="all">All Enquiry Statuses</option>
                  {INSPECTION_ENQUIRY_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50 text-xs sm:text-sm">
                  <TableHead className="font-bold">Ref #</TableHead>
                  <TableHead className="font-bold">Customer &amp; Company</TableHead>
                  <TableHead className="font-bold">Factory &amp; Scope</TableHead>
                  <TableHead className="font-bold">Assigned / Inspection</TableHead>
                  <TableHead className="font-bold">Enquiry Status</TableHead>
                  <TableHead className="text-right font-bold">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-12 text-sm text-slate-500">
                      {loading ? "Loading inspection enquiries..." : "No inspection enquiries found."}
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((enq) => (
                    <TableRow key={enq.id} className="hover:bg-slate-50/70">
                      <TableCell className="py-3.5 whitespace-nowrap">
                        <span className="font-mono text-xs font-extrabold text-slate-900">
                          {enq.enquiryRef}
                        </span>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {formatDate(enq.createdAt)}
                        </div>
                      </TableCell>

                      <TableCell className="py-3.5">
                        <div className="font-bold text-sm text-slate-900">{enq.name}</div>
                        <div className="text-xs text-slate-600">
                          {enq.companyName || enq.email}
                        </div>
                        <div className="text-xs text-slate-500">{enq.phone}</div>
                      </TableCell>

                      <TableCell className="py-3.5">
                        <div className="font-semibold text-sm text-slate-900">
                          {enq.factoryName || "Factory not specified"}
                        </div>
                        <div className="text-xs text-slate-600">{enq.inspectionType}</div>
                        {enq.poNumber && (
                          <div className="text-[11px] text-slate-500">
                            PO: {enq.poNumber} • Qty: {enq.orderQuantity || "N/A"}
                          </div>
                        )}
                      </TableCell>

                      <TableCell className="py-3.5">
                        {enq.convertedInspectionId ? (
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-xs font-bold">
                              <FileCheck2 className="w-3.5 h-3.5" />
                              {enq.convertedInspectionNumber}
                            </span>
                            <div className="text-xs text-slate-600">
                              Inspector: <strong>{enq.assignedInspectorName}</strong>
                            </div>
                            {enq.convertedInspectionStatus && (
                              <div className="text-[11px] font-bold text-slate-700">
                                Live Status: {enq.convertedInspectionStatus}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs font-semibold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200">
                            Not yet assigned
                          </span>
                        )}
                      </TableCell>

                      <TableCell className="py-3.5">
                        <select
                          aria-label={`Status for ${enq.name}`}
                          value={enq.status}
                          disabled={savingId === enq.id}
                          onChange={(e) => handleStatusChange(enq.id, e.target.value)}
                          className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-bold cursor-pointer"
                        >
                          {INSPECTION_ENQUIRY_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </TableCell>

                      <TableCell className="py-3.5 text-right whitespace-nowrap">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => {
                            setSelectedEnquiry(enq);
                            setSelectedInspectorId(enq.assignedInspectorId || "");
                          }}
                          className="h-9 px-3.5 bg-[#C8452A] hover:bg-[#B03820] text-white text-xs font-bold cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 mr-1.5" />
                          Manage &amp; Assign
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </main>

      {/* Enquiry Details & Assign Inspector Modal */}
      <Dialog
        open={Boolean(selectedEnquiry)}
        onOpenChange={(open) => !open && setSelectedEnquiry(null)}
      >
        <DialogContent className="sm:max-w-2xl bg-[#FAF6F0] border-[#E6D6BD] p-6 max-h-[90vh] overflow-y-auto">
          {selectedEnquiry && (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <DialogTitle className="text-xl font-extrabold text-[#1F1F1F]">
                    {selectedEnquiry.name} — {selectedEnquiry.enquiryRef}
                  </DialogTitle>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                      STATUS_BADGE[selectedEnquiry.status] || STATUS_BADGE.NEW
                    }`}
                  >
                    {selectedEnquiry.status}
                  </span>
                </div>
                <DialogDescription className="text-xs text-[#5C5650]">
                  Received {formatDate(selectedEnquiry.createdAt)}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 mt-2">
                {/* Customer & Factory Info */}
                <div className="bg-white rounded-2xl border border-[#E6D6BD] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-[#5C5650] flex items-center gap-1">
                      <Mail className="w-3.5 h-3.5 text-[#C8452A]" /> Email
                    </span>
                    <strong className="text-sm text-[#1F1F1F]">{selectedEnquiry.email}</strong>
                  </div>
                  <div>
                    <span className="text-[#5C5650] flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5 text-[#C8452A]" /> Phone
                    </span>
                    <strong className="text-sm text-[#1F1F1F]">{selectedEnquiry.phone}</strong>
                  </div>
                  <div>
                    <span className="text-[#5C5650] flex items-center gap-1">
                      <Building2 className="w-3.5 h-3.5 text-[#C8452A]" /> Company / Brand
                    </span>
                    <strong className="text-sm text-[#1F1F1F]">
                      {selectedEnquiry.companyName || "—"}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[#5C5650] flex items-center gap-1">
                      <Factory className="w-3.5 h-3.5 text-[#C8452A]" /> Factory
                    </span>
                    <strong className="text-sm text-[#1F1F1F]">
                      {selectedEnquiry.factoryName || "—"}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[#5C5650] flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#C8452A]" /> Location
                    </span>
                    <strong className="text-sm text-[#1F1F1F]">
                      {selectedEnquiry.factoryLocation || "—"}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[#5C5650] flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-[#C8452A]" /> Preferred Date
                    </span>
                    <strong className="text-sm text-[#1F1F1F]">
                      {selectedEnquiry.preferredDate || "—"}
                    </strong>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-[#5C5650] flex items-center gap-1">
                      <ClipboardCheck className="w-3.5 h-3.5 text-[#C8452A]" /> Type &amp; Quantity
                    </span>
                    <strong className="text-sm text-[#1F1F1F]">
                      {selectedEnquiry.inspectionType}{" "}
                      {selectedEnquiry.poNumber ? `• PO: ${selectedEnquiry.poNumber}` : ""}{" "}
                      {selectedEnquiry.orderQuantity ? `• Qty: ${selectedEnquiry.orderQuantity}` : ""}
                    </strong>
                  </div>
                  <div className="sm:col-span-2 pt-2 border-t border-slate-100">
                    <span className="text-[#5C5650] block mb-1">Requirements</span>
                    <p className="text-sm text-[#1F1F1F] whitespace-pre-wrap">
                      {selectedEnquiry.notes || "—"}
                    </p>
                  </div>
                </div>

                {/* Conversion / Assignment Panel */}
                <div className="bg-white rounded-2xl border border-[#E6D6BD] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-extrabold text-[#1F1F1F] flex items-center gap-1.5">
                      <UserCheck className="w-4 h-4 text-[#C8452A]" />
                      <span>Assign to QA Inspector</span>
                    </h3>
                    {selectedEnquiry.convertedInspectionId && (
                      <Link
                        href={`/inspections/${selectedEnquiry.convertedInspectionId}`}
                        className="text-xs font-bold text-[#C8452A] hover:underline"
                      >
                        Open {selectedEnquiry.convertedInspectionNumber} →
                      </Link>
                    )}
                  </div>

                  {selectedEnquiry.convertedInspectionId ? (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950">
                      This enquiry has been converted into inspection{" "}
                      <strong>{selectedEnquiry.convertedInspectionNumber}</strong> (Status:{" "}
                      <strong>{selectedEnquiry.convertedInspectionStatus || "NOT STARTED"}</strong>) assigned to{" "}
                      <strong>{selectedEnquiry.assignedInspectorName}</strong>.
                    </div>
                  ) : (
                    <p className="text-xs text-[#5C5650]">
                      Assigning an Inspector creates an inspection record under <strong>NOT STARTED</strong> linked to this enquiry.
                    </p>
                  )}

                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <select
                      aria-label="Select QA Inspector"
                      value={selectedInspectorId}
                      onChange={(e) => setSelectedInspectorId(e.target.value)}
                      className="flex-1 h-10 px-3 rounded-xl border border-[#E6D6BD] bg-[#FBF3E8]/50 text-sm font-semibold"
                    >
                      <option value="">Choose an active QA Inspector...</option>
                      {inspectors.map((ins) => (
                        <option key={ins.id} value={ins.id}>
                          {ins.name} ({ins.email})
                        </option>
                      ))}
                    </select>
                    <Button
                      type="button"
                      disabled={savingId === selectedEnquiry.id || !selectedInspectorId}
                      onClick={() =>
                        handleAssignToInspector(selectedEnquiry.id, selectedInspectorId)
                      }
                      className="h-10 px-5 bg-[#C8452A] hover:bg-[#B03820] text-white text-xs font-bold rounded-xl cursor-pointer"
                    >
                      {selectedEnquiry.convertedInspectionId
                        ? "Reassign Inspector"
                        : "Assign & Create Inspection"}
                    </Button>
                  </div>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
