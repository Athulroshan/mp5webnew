"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Search,
  RefreshCw,
  Download,
  Eye,
  FileSpreadsheet,
  AlertCircle,
  Image as ImageIcon,
  Save,
  Calendar,
  Pencil,
  Lock,
  CheckCircle2,
  Phone,
  Mail,
  Sparkles,
  ZoomIn,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { ENQUIRY_CATEGORIES, ENQUIRY_STATUSES } from "@/lib/enquiry-query";
import { SIZE_SYSTEM_CONFIG, SizeSystem } from "@/lib/sizing";

interface EnquiryStats {
  total: number;
  byStatus: Record<string, number>;
}

const STATUS_BADGE_STYLES: Record<string, string> = {
  New: "bg-sky-100 text-sky-900 border-sky-300",
  "Under Review": "bg-amber-100 text-amber-900 border-amber-300",
  Contacted: "bg-indigo-100 text-indigo-900 border-indigo-300",
  "In Progress": "bg-orange-100 text-orange-900 border-orange-300",
  Completed: "bg-emerald-100 text-emerald-900 border-emerald-300",
  Rejected: "bg-red-100 text-red-800 border-red-300",
};

export default function EnquiriesManager() {
  const [enquiries, setEnquiries] = useState<any[]>([]);
  const [stats, setStats] = useState<EnquiryStats>({
    total: 0,
    byStatus: Object.fromEntries(ENQUIRY_STATUSES.map((s) => [s, 0])),
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [selectedEnquiry, setSelectedEnquiry] = useState<any | null>(null);
  const [previewImage, setPreviewImage] = useState<{ src: string; label: string } | null>(null);

  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [savingDetail, setSavingDetail] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [editForm, setEditForm] = useState({
    enquiryStatus: "New",
    internalNotes: "",
    fullName: "",
    email: "",
    phone: "",
    organisation: "",
    orderQuantity: "",
    sizesBreakdown: "",
    additionalNotes: "",
  });

  const getAuthHeaders = (): Record<string, string> => {
    if (typeof window === "undefined") return {};
    const token = localStorage.getItem("auth_token");
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  const fetchEnquiries = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set("category", ENQUIRY_CATEGORIES.CUSTOM_STUDIO);
      if (searchQuery.trim()) params.set("q", searchQuery.trim());
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (dateFrom) params.set("dateFrom", dateFrom);
      if (dateTo) params.set("dateTo", dateTo);

      const res = await fetch(`/api/admin/enquiries?${params.toString()}`, {
        headers: getAuthHeaders(),
        credentials: "include",
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || json.message || "Could not load customer enquiries");
      }
      setEnquiries(json.enquiries || []);
      if (json.stats) {
        setStats(json.stats);
      }
    } catch (err: any) {
      setError(err?.message || "Could not load customer enquiries");
    } finally {
      setLoading(false);
    }
  }, [searchQuery, statusFilter, dateFrom, dateTo]);

  useEffect(() => {
    fetchEnquiries();
  }, [fetchEnquiries]);

  const openEnquiryDetail = (enq: any) => {
    setSelectedEnquiry(enq);
    setEditMode(false);
    setSaveNotice(null);
    setEditForm({
      enquiryStatus: enq.enquiryStatus || "New",
      internalNotes: enq.internalNotes || "",
      fullName: enq.fullName || "",
      email: enq.email || "",
      phone: enq.phone || "",
      organisation: enq.organisation || "",
      orderQuantity: enq.orderQuantity || "",
      sizesBreakdown: enq.sizesBreakdown || "",
      additionalNotes: enq.additionalNotes || "",
    });
  };

  const handleQuickStatusChange = async (id: string, nextStatus: string) => {
    setUpdatingId(id);
    try {
      const res = await fetch(`/api/admin/enquiries/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeaders(),
        },
        credentials: "include",
        body: JSON.stringify({ enquiryStatus: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        alert(json.error || "Could not update status");
        return;
      }
      await fetchEnquiries();
      if (selectedEnquiry?.id === id) {
        setSelectedEnquiry(json.enquiry);
        setEditForm((prev) => ({ ...prev, enquiryStatus: json.enquiry.enquiryStatus }));
      }
    } catch {
      alert("Error updating enquiry status");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleSaveDetailChanges = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEnquiry) return;
    setSavingDetail(true);
    setSaveNotice(null);

    try {
      const payload: Record<string, string> = {
        enquiryStatus: editForm.enquiryStatus,
        internalNotes: editForm.internalNotes,
      };
      if (editMode) {
        payload.fullName = editForm.fullName;
        payload.email = editForm.email;
        payload.phone = editForm.phone;
        payload.organisation = editForm.organisation;
        payload.orderQuantity = editForm.orderQuantity;
        payload.sizesBreakdown = editForm.sizesBreakdown;
        payload.additionalNotes = editForm.additionalNotes;
      }

      const res = await fetch(`/api/admin/enquiries/${selectedEnquiry.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeaders(),
        },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        alert(json.error || "Could not save changes");
        return;
      }

      setSelectedEnquiry(json.enquiry);
      setEditMode(false);
      setSaveNotice("Saved successfully.");
      await fetchEnquiries();
    } catch {
      alert("Error saving enquiry changes");
    } finally {
      setSavingDetail(false);
    }
  };

  const handleExport = (format: "csv" | "xlsx") => {
    const params = new URLSearchParams({
      format,
      category: ENQUIRY_CATEGORIES.CUSTOM_STUDIO,
    });
    if (searchQuery.trim()) params.set("q", searchQuery.trim());
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);
    window.open(`/api/admin/enquiries/export?${params.toString()}`, "_blank");
  };

  const getFileUrl = (enquiryId: string, storagePath: string, download = false) => {
    const params = new URLSearchParams({
      enquiryId,
      path: storagePath,
    });
    if (download) params.set("download", "1");
    return `/api/admin/enquiries/file?${params.toString()}`;
  };

  const formatReadableDate = (val: string) =>
    new Intl.DateTimeFormat("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Kolkata",
    }).format(new Date(val));

  const statusBadge = (status: string) => (
    <Badge
      className={`${STATUS_BADGE_STYLES[status] || "bg-slate-100 text-slate-800 border-slate-200"} border text-xs font-bold px-2.5 py-0.5`}
    >
      {status}
    </Badge>
  );

  const newCount = stats.byStatus?.["New"] || 0;

  return (
    <div className="space-y-5">
      {/* ── New Enquiries Attention Banner (if any New enquiries exist) ───── */}
      {newCount > 0 && (
        <div className="bg-sky-50 border-2 border-sky-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-sky-600 text-white flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <p className="text-base font-extrabold text-sky-950">
                You have {newCount} New Customer {newCount === 1 ? "Enquiry" : "Enquiries"} Waiting
              </p>
              <p className="text-sm text-sky-800">
                Click the button to show only new enquiries, or click <strong>View Details</strong> on any row below.
              </p>
            </div>
          </div>
          <Button
            type="button"
            onClick={() => setStatusFilter(statusFilter === "New" ? "all" : "New")}
            className="bg-sky-700 hover:bg-sky-800 text-white font-bold text-sm h-10 px-4 shrink-0 cursor-pointer"
          >
            {statusFilter === "New" ? "Show All Enquiries" : `Show New Enquiries (${newCount})`}
          </Button>
        </div>
      )}

      {/* ── Easy Summary Count Cards ──────────────────────────────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        <button
          type="button"
          onClick={() => setStatusFilter("all")}
          className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
            statusFilter === "all"
              ? "bg-slate-900 text-white border-slate-900 shadow-sm"
              : "bg-white text-slate-900 border-slate-200 hover:border-slate-300"
          }`}
        >
          <div className="text-xs font-bold uppercase tracking-wide opacity-80">
            All Enquiries
          </div>
          <div className="text-3xl font-extrabold mt-1">{stats.total}</div>
        </button>

        {ENQUIRY_STATUSES.map((st) => {
          const active = statusFilter === st;
          const isNew = st === "New" && (stats.byStatus?.[st] || 0) > 0;
          return (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(active ? "all" : st)}
              className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                active
                  ? "bg-[#C8452A] text-white border-[#C8452A] shadow-sm"
                  : isNew
                  ? "bg-sky-50 text-sky-950 border-sky-300 hover:border-sky-400"
                  : "bg-white text-slate-900 border-slate-200 hover:border-slate-300"
              }`}
            >
              <div className="text-xs font-bold uppercase tracking-wide opacity-85 truncate">
                {st}
              </div>
              <div className="text-3xl font-extrabold mt-1">{stats.byStatus?.[st] || 0}</div>
            </button>
          );
        })}
      </div>

      {/* ── Search, Filters & Customer List Card ──────────────────────────── */}
      <Card className="shadow-sm border-slate-200">
        <CardHeader className="space-y-4 pb-5 border-b border-slate-100">
          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3">
            <div>
              <CardTitle className="text-lg sm:text-xl font-extrabold text-slate-900">
                Custom Studio Enquiries ({enquiries.length})
              </CardTitle>
              <CardDescription className="text-sm text-slate-600 mt-0.5">
                Click <strong>View Details</strong> on any customer to see their T-shirt pictures, change status, or write private notes.
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={fetchEnquiries}
                className="h-10 px-4 text-sm font-semibold cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 mr-1.5 ${loading ? "animate-spin" : ""}`} />
                Refresh List
              </Button>

              <Button
                type="button"
                variant="outline"
                onClick={() => handleExport("csv")}
                className="h-10 px-4 text-sm font-semibold cursor-pointer"
              >
                <Download className="w-4 h-4 mr-1.5" /> Download CSV
              </Button>

              <Button
                type="button"
                variant="outline"
                onClick={() => handleExport("xlsx")}
                className="h-10 px-4 text-sm font-semibold bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 mr-1.5" /> Download Excel
              </Button>
            </div>
          </div>

          {/* Search & Filter Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 pt-1">
            <div className="relative lg:col-span-5">
              <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
              <Input
                placeholder="Search customer name, email, or reference number..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 text-sm h-10"
              />
            </div>

            <div className="lg:col-span-2">
              <select
                aria-label="Filter by Status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full h-10 px-3 rounded-md border border-slate-200 bg-white text-sm text-slate-800 font-medium"
              >
                <option value="all">All Statuses</option>
                {ENQUIRY_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2 relative flex items-center">
              <Calendar className="w-4 h-4 absolute left-3 text-slate-400 pointer-events-none" />
              <Input
                type="date"
                aria-label="From Date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                title="Show enquiries from this date"
                className="pl-9 text-sm h-10"
              />
            </div>

            <div className="lg:col-span-2 relative flex items-center">
              <Calendar className="w-4 h-4 absolute left-3 text-slate-400 pointer-events-none" />
              <Input
                type="date"
                aria-label="To Date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                title="Show enquiries up to this date"
                className="pl-9 text-sm h-10"
              />
            </div>

            {(searchQuery || statusFilter !== "all" || dateFrom || dateTo) && (
              <div className="lg:col-span-1 flex items-center">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setSearchQuery("");
                    setStatusFilter("all");
                    setDateFrom("");
                    setDateTo("");
                  }}
                  className="h-10 w-full text-sm font-semibold text-slate-700 cursor-pointer"
                >
                  Clear
                </Button>
              </div>
            )}
          </div>
        </CardHeader>

        <CardContent className="p-0 overflow-x-auto">
          {error && (
            <div className="m-4 p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-800 flex items-center gap-2.5">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50 text-sm">
                <TableHead className="font-bold text-slate-700">Reference #</TableHead>
                <TableHead className="font-bold text-slate-700">Customer Name</TableHead>
                <TableHead className="font-bold text-slate-700">Phone &amp; Email</TableHead>
                <TableHead className="font-bold text-slate-700">Product &amp; Qty</TableHead>
                <TableHead className="font-bold text-slate-700">Date Received</TableHead>
                <TableHead className="font-bold text-slate-700">Status</TableHead>
                <TableHead className="text-right font-bold text-slate-700">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {enquiries.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-14 text-sm text-slate-500">
                    {loading
                      ? "Loading customer enquiries..."
                      : "No customer enquiries found matching your filter."}
                  </TableCell>
                </TableRow>
              ) : (
                enquiries.map((enq) => {
                  const prod = enq.productDetails || {};
                  const isNewRow = enq.enquiryStatus === "New";
                  return (
                    <TableRow
                      key={enq.id}
                      className={
                        isNewRow
                          ? "bg-sky-50/40 hover:bg-sky-50/70"
                          : "hover:bg-slate-50/80"
                      }
                    >
                      <TableCell className="whitespace-nowrap py-4">
                        <div className="font-mono text-sm font-bold text-slate-900">
                          {enq.enquiryNumber}
                        </div>
                        {isNewRow && (
                          <Badge className="mt-1 bg-sky-600 text-white border-0 text-[11px] font-bold">
                            NEW ENQUIRY
                          </Badge>
                        )}
                      </TableCell>

                      <TableCell className="py-4">
                        <div className="text-base font-bold text-slate-900">
                          {enq.fullName}
                        </div>
                        {enq.organisation && (
                          <div className="text-xs font-medium text-slate-600 mt-0.5">
                            {enq.organisation}
                          </div>
                        )}
                      </TableCell>

                      <TableCell className="py-4">
                        <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 whitespace-nowrap">
                          <Phone className="w-3.5 h-3.5 text-[#C8452A]" />
                          <span>{enq.phone}</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-sm text-slate-700 mt-0.5">
                          <Mail className="w-3.5 h-3.5 text-slate-400" />
                          <span>{enq.email}</span>
                        </div>
                      </TableCell>

                      <TableCell className="py-4">
                        <div className="text-sm font-semibold text-slate-900">
                          {prod.style || "Custom T-Shirt"}
                        </div>
                        <div className="text-xs font-medium text-slate-600 mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span>Qty: {enq.orderQuantity}</span>
                          {(enq.sizeSystem === "standard" || enq.sizeSystem === "inch") && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-700">
                              {SIZE_SYSTEM_CONFIG[enq.sizeSystem as SizeSystem].shortLabel}
                            </span>
                          )}
                        </div>
                      </TableCell>

                      <TableCell className="text-sm text-slate-700 whitespace-nowrap py-4">
                        {formatReadableDate(enq.createdAt)}
                      </TableCell>

                      <TableCell className="py-4">
                        <select
                          aria-label={`Status for ${enq.fullName}`}
                          value={enq.enquiryStatus}
                          disabled={updatingId === enq.id}
                          onChange={(e) => handleQuickStatusChange(enq.id, e.target.value)}
                          className="h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 font-semibold cursor-pointer"
                        >
                          {ENQUIRY_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </TableCell>

                      <TableCell className="text-right py-4">
                        <Button
                          type="button"
                          onClick={() => openEnquiryDetail(enq)}
                          className="h-10 px-4 bg-[#C8452A] hover:bg-[#B03820] text-white font-bold text-sm cursor-pointer shadow-2xs"
                        >
                          <Eye className="w-4 h-4 mr-1.5" />
                          View Details
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* ── Easy Customer Enquiry Details Modal ─────────────────────────────── */}
      <Dialog
        open={Boolean(selectedEnquiry)}
        onOpenChange={(open) => !open && setSelectedEnquiry(null)}
      >
        <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto bg-white">
          {selectedEnquiry && (
            <>
              <DialogHeader className="border-b pb-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <DialogTitle className="text-xl font-extrabold flex flex-wrap items-center gap-2.5 text-slate-900">
                      <span>{selectedEnquiry.fullName}</span>
                      {statusBadge(selectedEnquiry.enquiryStatus)}
                    </DialogTitle>
                    <DialogDescription className="text-sm text-slate-600 mt-1">
                      Reference: <strong className="font-mono text-slate-900">{selectedEnquiry.enquiryNumber}</strong> &bull; Received: {formatReadableDate(selectedEnquiry.createdAt)}
                    </DialogDescription>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setEditMode((v) => !v)}
                    className="h-9 px-3.5 text-sm font-semibold cursor-pointer"
                  >
                    <Pencil className="w-4 h-4 mr-1.5" />
                    {editMode ? "Cancel Editing" : "Edit Customer Info"}
                  </Button>
                </div>
              </DialogHeader>

              <form onSubmit={handleSaveDetailChanges} className="space-y-6 pt-3 text-sm">
                {saveNotice && (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 flex items-center gap-2 font-bold text-sm">
                    <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600" />
                    <span>{saveNotice}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {/* Left: Customer Contact & Order Information */}
                  <div className="p-4 sm:p-5 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                    <h4 className="font-extrabold text-slate-900 text-base">
                      Customer &amp; Order Information
                    </h4>

                    {editMode ? (
                      <div className="space-y-3">
                        <div>
                          <label className="text-xs font-bold text-slate-700">Customer Name</label>
                          <Input
                            required
                            value={editForm.fullName}
                            onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                            className="h-10 text-sm bg-white mt-1"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="text-xs font-bold text-slate-700">Email Address</label>
                            <Input
                              required
                              type="email"
                              value={editForm.email}
                              onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                              className="h-10 text-sm bg-white mt-1"
                            />
                          </div>
                          <div>
                            <label className="text-xs font-bold text-slate-700">Phone Number</label>
                            <Input
                              required
                              value={editForm.phone}
                              onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                              className="h-10 text-sm bg-white mt-1"
                            />
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="text-xs font-bold text-slate-700">Company / School</label>
                            <Input
                              value={editForm.organisation}
                              onChange={(e) => setEditForm({ ...editForm, organisation: e.target.value })}
                              className="h-10 text-sm bg-white mt-1"
                            />
                          </div>
                          <div>
                            <label className="text-xs font-bold text-slate-700">Order Quantity</label>
                            <Input
                              required
                              value={editForm.orderQuantity}
                              onChange={(e) => setEditForm({ ...editForm, orderQuantity: e.target.value })}
                              className="h-10 text-sm bg-white mt-1"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="text-xs font-bold text-slate-700">Sizes Needed</label>
                          <Input
                            value={editForm.sizesBreakdown}
                            onChange={(e) => setEditForm({ ...editForm, sizesBreakdown: e.target.value })}
                            className="h-10 text-sm bg-white mt-1"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-bold text-slate-700">Customer Message / Notes</label>
                          <Textarea
                            rows={3}
                            value={editForm.additionalNotes}
                            onChange={(e) => setEditForm({ ...editForm, additionalNotes: e.target.value })}
                            className="text-sm bg-white mt-1"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2.5 text-sm text-slate-800">
                        <p>
                          <span className="font-bold text-slate-900">Customer Name:</span>{" "}
                          {selectedEnquiry.fullName}
                        </p>
                        <p>
                          <span className="font-bold text-slate-900">Phone Number:</span>{" "}
                          <a href={`tel:${selectedEnquiry.phone}`} className="text-[#C8452A] font-bold hover:underline">
                            {selectedEnquiry.phone}
                          </a>
                        </p>
                        <p>
                          <span className="font-bold text-slate-900">Email Address:</span>{" "}
                          <a href={`mailto:${selectedEnquiry.email}`} className="text-[#C8452A] font-semibold hover:underline">
                            {selectedEnquiry.email}
                          </a>
                        </p>
                        <p>
                          <span className="font-bold text-slate-900">Company / School:</span>{" "}
                          {selectedEnquiry.organisation || "Not entered"}
                        </p>
                        <p>
                          <span className="font-bold text-slate-900">Order Quantity:</span>{" "}
                          {selectedEnquiry.orderQuantity}
                        </p>
                        {(selectedEnquiry.sizeSystem === "standard" ||
                          selectedEnquiry.sizeSystem === "inch") ? (
                          <div className="pt-1 space-y-1.5">
                            <p>
                              <span className="font-bold text-slate-900">Sizing System:</span>{" "}
                              <span className="inline-block px-2 py-0.5 rounded-full bg-white border border-slate-300 text-xs font-bold text-slate-900">
                                {SIZE_SYSTEM_CONFIG[selectedEnquiry.sizeSystem as SizeSystem].label}
                              </span>
                            </p>
                            <div>
                              <span className="font-bold text-slate-900 block mb-1">
                                Size-Wise Breakdown:
                              </span>
                              <div className="flex flex-wrap gap-1.5">
                                {SIZE_SYSTEM_CONFIG[
                                  selectedEnquiry.sizeSystem as SizeSystem
                                ].sizes.map((sz) => {
                                  const q = Number(
                                    selectedEnquiry.sizeQuantities?.quantities?.[sz] ?? 0
                                  );
                                  return (
                                    <span
                                      key={sz}
                                      className={`px-2.5 py-1 rounded-lg border text-xs font-bold ${
                                        q > 0
                                          ? "bg-[#C8452A]/10 border-[#C8452A]/30 text-[#C8452A]"
                                          : "bg-white border-slate-200 text-slate-400"
                                      }`}
                                    >
                                      {sz}: {q}
                                    </span>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        ) : (
                          <p>
                            <span className="font-bold text-slate-900">Sizes Needed:</span>{" "}
                            {selectedEnquiry.sizesBreakdown || "Not specified"}
                          </p>
                        )}
                        <div className="pt-1">
                          <span className="font-bold text-slate-900 block mb-1">
                            Customer Message / Requirements:
                          </span>
                          <div className="p-3 bg-white border border-slate-200 rounded-xl text-sm whitespace-pre-wrap">
                            {selectedEnquiry.additionalNotes || "No extra notes provided."}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Right: Status + Private Staff Notes + T-Shirt Details */}
                  <div className="space-y-4">
                    <div className="p-4 sm:p-5 bg-amber-50 border-2 border-amber-200 rounded-2xl space-y-3">
                      <h4 className="font-extrabold text-amber-950 text-base flex items-center gap-2">
                        <Lock className="w-4 h-4 text-amber-700" />
                        Status &amp; Private Staff Notes
                      </h4>

                      <div>
                        <label className="text-sm font-bold text-amber-950 block mb-1">
                          Update Enquiry Status
                        </label>
                        <select
                          value={editForm.enquiryStatus}
                          onChange={(e) => setEditForm({ ...editForm, enquiryStatus: e.target.value })}
                          className="w-full h-11 px-3 rounded-lg border border-amber-300 bg-white text-sm font-bold text-slate-900 cursor-pointer"
                        >
                          {ENQUIRY_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="text-sm font-bold text-amber-950 block mb-1">
                          Internal Staff Notes (Private — Customer Cannot See)
                        </label>
                        <Textarea
                          rows={4}
                          placeholder="Write notes here (e.g., called customer, price quoted, delivery date)..."
                          value={editForm.internalNotes}
                          onChange={(e) => setEditForm({ ...editForm, internalNotes: e.target.value })}
                          className="text-sm bg-white border-amber-300"
                        />
                      </div>

                      <Button
                        type="submit"
                        disabled={savingDetail}
                        className="w-full h-11 bg-[#C8452A] hover:bg-[#B03820] text-white font-bold text-sm cursor-pointer shadow-xs"
                      >
                        <Save className="w-4 h-4 mr-2" />
                        {savingDetail ? "Saving Changes..." : "Save Status & Notes"}
                      </Button>
                    </div>

                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2 text-sm">
                      <h4 className="font-extrabold text-slate-900 text-sm uppercase tracking-wide">
                        T-Shirt Style &amp; Colours
                      </h4>
                      <p>
                        <strong>Style:</strong> {selectedEnquiry.productDetails?.style || "Custom T-Shirt"} (
                        {selectedEnquiry.productDetails?.material || "Cotton"})
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        {["body", "sleeves", "collar"].map((part) => {
                          const hex = selectedEnquiry.designConfiguration?.colors?.[part] || "#ffffff";
                          const cname = selectedEnquiry.designConfiguration?.colorsNames?.[part];
                          return (
                            <span
                              key={part}
                              className="inline-flex items-center gap-1.5 px-3 py-1 bg-white border border-slate-200 rounded-full text-xs font-semibold"
                            >
                              <span
                                className="w-3.5 h-3.5 rounded-full border border-black/20"
                                style={{ backgroundColor: hex }}
                              />
                              <span className="capitalize">{part}:</span>
                              <strong>{cname || hex}</strong>
                            </span>
                          );
                        })}
                      </div>
                      {Array.isArray(selectedEnquiry.designConfiguration?.placedElements) &&
                        selectedEnquiry.designConfiguration.placedElements.length > 0 && (
                          <div className="pt-1">
                            <strong>Added Logos &amp; Text:</strong>
                            <ul className="list-disc pl-5 mt-1 space-y-0.5 text-xs text-slate-700">
                              {selectedEnquiry.designConfiguration.placedElements.map(
                                (el: any, i: number) => (
                                  <li key={i}>
                                    <span className="font-bold capitalize">{el.view}:</span>{" "}
                                    {el.type === "text" ? (
                                      <span className="whitespace-pre-line inline-block align-top font-medium text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200">
                                        {el.text || ""}
                                      </span>
                                    ) : (
                                      "Customer Logo"
                                    )}
                                  </li>
                                )
                              )}
                            </ul>
                          </div>
                        )}
                    </div>
                  </div>
                </div>

                {/* Generated 4-Side Design Previews */}
                <div className="space-y-3 pt-2 border-t">
                  <div className="flex items-center justify-between">
                    <h4 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
                      <ImageIcon className="w-5 h-5 text-[#C8452A]" />
                      T-Shirt Design Pictures ({(selectedEnquiry.generatedSampleUrls || []).length})
                    </h4>
                    <span className="text-xs text-slate-500">Click any picture to view larger</span>
                  </div>

                  {(selectedEnquiry.generatedSampleUrls || []).length === 0 ? (
                    <p className="text-sm text-slate-500">No design pictures attached.</p>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                      {selectedEnquiry.generatedSampleUrls.map((file: any, idx: number) => {
                        const viewUrl = getFileUrl(selectedEnquiry.id, file.storagePath, false);
                        const dlUrl = getFileUrl(selectedEnquiry.id, file.storagePath, true);
                        return (
                          <div
                            key={idx}
                            className="border border-slate-200 rounded-2xl p-2.5 bg-slate-50 flex flex-col justify-between gap-2.5"
                          >
                            <button
                              type="button"
                              onClick={() => setPreviewImage({ src: viewUrl, label: file.label })}
                              className="cursor-pointer block w-full overflow-hidden rounded-xl border border-slate-200 bg-white relative group"
                              title="Click to zoom in"
                            >
                              <img
                                src={viewUrl}
                                alt={file.label}
                                className="w-full h-40 object-contain group-hover:scale-105 transition-transform"
                              />
                              <span className="absolute bottom-1.5 right-1.5 bg-black/60 text-white rounded-full p-1">
                                <ZoomIn className="w-3.5 h-3.5" />
                              </span>
                            </button>
                            <div className="space-y-1.5">
                              <div className="font-bold text-xs text-slate-900 truncate text-center">
                                {file.label}
                              </div>
                              <a
                                href={dlUrl}
                                download={file.filename}
                                className="w-full py-1.5 px-2.5 rounded-lg bg-white border border-slate-300 hover:border-[#C8452A] text-xs font-bold text-[#C8452A] flex items-center justify-center gap-1.5 transition-colors"
                              >
                                <Download className="w-3.5 h-3.5" /> Download Image
                              </a>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Uploaded Customer Reference Images */}
                {(selectedEnquiry.referenceImageUrls || []).length > 0 && (
                  <div className="space-y-3 pt-2 border-t">
                    <h4 className="font-extrabold text-slate-900 text-base">
                      Customer Uploaded Logos &amp; Reference Pictures ({selectedEnquiry.referenceImageUrls.length})
                    </h4>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                      {selectedEnquiry.referenceImageUrls.map((file: any, idx: number) => {
                        const viewUrl = getFileUrl(selectedEnquiry.id, file.storagePath, false);
                        const dlUrl = getFileUrl(selectedEnquiry.id, file.storagePath, true);
                        return (
                          <div
                            key={idx}
                            className="border border-slate-200 rounded-2xl p-2.5 bg-slate-50 flex flex-col justify-between gap-2.5"
                          >
                            <button
                              type="button"
                              onClick={() => setPreviewImage({ src: viewUrl, label: file.label })}
                              className="cursor-pointer block w-full overflow-hidden rounded-xl border border-slate-200 bg-white relative group"
                              title="Click to zoom in"
                            >
                              <img
                                src={viewUrl}
                                alt={file.label}
                                className="w-full h-36 object-contain group-hover:scale-105 transition-transform"
                              />
                              <span className="absolute bottom-1.5 right-1.5 bg-black/60 text-white rounded-full p-1">
                                <ZoomIn className="w-3.5 h-3.5" />
                              </span>
                            </button>
                            <div className="space-y-1.5">
                              <div className="font-bold text-xs text-slate-900 truncate text-center">
                                {file.label}
                              </div>
                              <a
                                href={dlUrl}
                                download={file.filename}
                                className="w-full py-1.5 px-2.5 rounded-lg bg-white border border-slate-300 hover:border-[#C8452A] text-xs font-bold text-[#C8452A] flex items-center justify-center gap-1.5 transition-colors"
                              >
                                <Download className="w-3.5 h-3.5" /> Download Image
                              </a>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* ── Enlarged Image Lightbox Modal ─────────────────────────────────── */}
      <Dialog
        open={Boolean(previewImage)}
        onOpenChange={(open) => !open && setPreviewImage(null)}
      >
        <DialogContent className="max-w-3xl bg-white">
          {previewImage && (
            <>
              <DialogHeader>
                <DialogTitle className="text-lg font-bold">{previewImage.label}</DialogTitle>
              </DialogHeader>
              <div className="flex items-center justify-center bg-slate-50 rounded-2xl border p-4">
                <img
                  src={previewImage.src}
                  alt={previewImage.label}
                  className="max-h-[72vh] w-auto object-contain rounded-lg"
                />
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
