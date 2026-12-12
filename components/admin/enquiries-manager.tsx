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
  Inbox,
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
import { ENQUIRY_STATUSES } from "@/lib/enquiry-query";

interface EnquiryStats {
  total: number;
  byStatus: Record<string, number>;
}

const STATUS_BADGE_STYLES: Record<string, string> = {
  New: "bg-sky-100 text-sky-800 border-sky-200",
  "Under Review": "bg-amber-100 text-amber-800 border-amber-200",
  Contacted: "bg-indigo-100 text-indigo-800 border-indigo-200",
  "In Progress": "bg-orange-100 text-orange-800 border-orange-200",
  Completed: "bg-emerald-100 text-emerald-800 border-emerald-200",
  Rejected: "bg-red-100 text-red-700 border-red-200",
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

  // Modal edit form state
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
        throw new Error(json.error || json.message || "Failed to load enquiries");
      }
      setEnquiries(json.enquiries || []);
      if (json.stats) {
        setStats(json.stats);
      }
    } catch (err: any) {
      setError(err?.message || "Could not load enquiries");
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
        alert(json.error || "Failed to update status");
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
        alert(json.error || "Failed to save enquiry changes");
        return;
      }

      setSelectedEnquiry(json.enquiry);
      setEditMode(false);
      setSaveNotice("Changes saved.");
      await fetchEnquiries();
    } catch {
      alert("Error saving enquiry changes");
    } finally {
      setSavingDetail(false);
    }
  };

  const handleExport = (format: "csv" | "xlsx") => {
    const params = new URLSearchParams({ format });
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

  const formatIstDate = (val: string) =>
    new Intl.DateTimeFormat("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Kolkata",
    }).format(new Date(val));

  const statusBadge = (status: string) => (
    <Badge
      className={`${STATUS_BADGE_STYLES[status] || "bg-slate-100 text-slate-800 border-slate-200"} border text-[11px] font-semibold`}
    >
      {status}
    </Badge>
  );

  return (
    <div className="space-y-5">
      {/* ── Dashboard Statistics Cards ────────────────────────────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        <button
          type="button"
          onClick={() => setStatusFilter("all")}
          className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
            statusFilter === "all"
              ? "bg-slate-900 text-white border-slate-900 shadow-sm"
              : "bg-white text-slate-800 border-slate-200 hover:border-slate-300"
          }`}
        >
          <div className="text-[11px] font-semibold uppercase tracking-wider opacity-75">
            Total Enquiries
          </div>
          <div className="text-2xl font-extrabold mt-1">{stats.total}</div>
        </button>

        {ENQUIRY_STATUSES.map((st) => {
          const active = statusFilter === st;
          return (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(active ? "all" : st)}
              className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                active
                  ? "bg-[#C8452A] text-white border-[#C8452A] shadow-sm"
                  : "bg-white text-slate-800 border-slate-200 hover:border-slate-300"
              }`}
            >
              <div className="text-[11px] font-semibold uppercase tracking-wider opacity-75 truncate">
                {st}
              </div>
              <div className="text-2xl font-extrabold mt-1">{stats.byStatus?.[st] || 0}</div>
            </button>
          );
        })}
      </div>

      {/* ── Search, Filters & Table Card ──────────────────────────────────── */}
      <Card className="shadow-sm border-slate-200">
        <CardHeader className="space-y-4 pb-4 border-b border-slate-100">
          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3">
            <div>
              <CardTitle className="text-lg flex items-center gap-2">
                <Inbox className="w-5 h-5 text-[#C8452A]" />
                <span>Custom Design Enquiries ({enquiries.length})</span>
              </CardTitle>
              <CardDescription>
                Review customer submissions, inspect generated previews &amp; references, manage statuses, and add private admin notes.
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={fetchEnquiries}
                className="h-9 text-xs"
              >
                <RefreshCw className={`w-3.5 h-3.5 mr-1 ${loading ? "animate-spin" : ""}`} />
                Refresh
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleExport("csv")}
                className="h-9 text-xs"
              >
                <Download className="w-3.5 h-3.5 mr-1" /> Export CSV
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleExport("xlsx")}
                className="h-9 text-xs bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 mr-1" /> Export Excel
              </Button>
            </div>
          </div>

          {/* Search & Filter Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
            <div className="relative lg:col-span-5">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <Input
                placeholder="Search customer name, email, or enquiry ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 text-xs h-9"
              />
            </div>

            <div className="lg:col-span-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full h-9 px-2.5 rounded-md border border-slate-200 bg-white text-xs text-slate-700"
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
              <Calendar className="w-3.5 h-3.5 absolute left-2.5 text-slate-400 pointer-events-none" />
              <Input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                title="From date"
                className="pl-8 text-xs h-9"
              />
            </div>

            <div className="lg:col-span-2 relative flex items-center">
              <Calendar className="w-3.5 h-3.5 absolute left-2.5 text-slate-400 pointer-events-none" />
              <Input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                title="To date"
                className="pl-8 text-xs h-9"
              />
            </div>

            {(searchQuery || statusFilter !== "all" || dateFrom || dateTo) && (
              <div className="lg:col-span-1 flex items-center">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearchQuery("");
                    setStatusFilter("all");
                    setDateFrom("");
                    setDateTo("");
                  }}
                  className="h-9 w-full text-xs text-slate-600"
                >
                  Clear
                </Button>
              </div>
            )}
          </div>
        </CardHeader>

        <CardContent className="p-0 overflow-x-auto">
          {error && (
            <div className="m-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50">
                <TableHead>Enquiry ID</TableHead>
                <TableHead>Customer Name</TableHead>
                <TableHead>Customer Email</TableHead>
                <TableHead>Phone Number</TableHead>
                <TableHead>Product</TableHead>
                <TableHead>Submission Date</TableHead>
                <TableHead>Current Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {enquiries.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-12 text-xs text-slate-500">
                    {loading
                      ? "Loading enquiries..."
                      : "No enquiries match your current search or filter criteria."}
                  </TableCell>
                </TableRow>
              ) : (
                enquiries.map((enq) => {
                  const prod = enq.productDetails || {};
                  return (
                    <TableRow key={enq.id} className="hover:bg-slate-50/80">
                      <TableCell className="font-mono text-xs font-bold text-slate-800 whitespace-nowrap">
                        {enq.enquiryNumber}
                      </TableCell>
                      <TableCell>
                        <div className="text-xs font-semibold text-slate-900">{enq.fullName}</div>
                        {enq.organisation && (
                          <div className="text-[11px] text-slate-500">{enq.organisation}</div>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-slate-700">{enq.email}</TableCell>
                      <TableCell className="text-xs text-slate-700 whitespace-nowrap">
                        {enq.phone}
                      </TableCell>
                      <TableCell>
                        <div className="text-xs font-medium text-slate-800">
                          {prod.style || "Custom T-Shirt"}
                        </div>
                        <div className="text-[11px] text-slate-500">Qty: {enq.orderQuantity}</div>
                      </TableCell>
                      <TableCell className="text-xs text-slate-600 whitespace-nowrap">
                        {formatIstDate(enq.createdAt)}
                      </TableCell>
                      <TableCell>
                        <select
                          value={enq.enquiryStatus}
                          disabled={updatingId === enq.id}
                          onChange={(e) => handleQuickStatusChange(enq.id, e.target.value)}
                          className="h-8 px-2 rounded-md border border-slate-200 bg-white text-xs text-slate-800 font-medium"
                        >
                          {ENQUIRY_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => openEnquiryDetail(enq)}
                          className="h-8 text-xs"
                        >
                          <Eye className="w-3.5 h-3.5 mr-1" /> Open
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

      {/* ── Individual Enquiry Details & Management Modal ─────────────────── */}
      <Dialog
        open={Boolean(selectedEnquiry)}
        onOpenChange={(open) => !open && setSelectedEnquiry(null)}
      >
        <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto bg-white">
          {selectedEnquiry && (
            <>
              <DialogHeader className="border-b pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <DialogTitle className="text-lg flex flex-wrap items-center gap-2">
                      <span className="font-mono">{selectedEnquiry.enquiryNumber}</span>
                      {statusBadge(selectedEnquiry.enquiryStatus)}
                    </DialogTitle>
                    <DialogDescription className="text-xs">
                      Submitted on {formatIstDate(selectedEnquiry.createdAt)} (IST)
                    </DialogDescription>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setEditMode((v) => !v)}
                    className="h-8 text-xs"
                  >
                    <Pencil className="w-3.5 h-3.5 mr-1" />
                    {editMode ? "Cancel Field Edit" : "Edit Enquiry Info"}
                  </Button>
                </div>
              </DialogHeader>

              <form onSubmit={handleSaveDetailChanges} className="space-y-6 pt-3 text-xs">
                {saveNotice && (
                  <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 flex items-center gap-2 font-semibold">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{saveNotice}</span>
                  </div>
                )}

                {/* Customer & Order Specifications */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                    <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">
                      Customer &amp; Order Details
                    </h4>

                    {editMode ? (
                      <div className="space-y-2">
                        <div>
                          <label className="text-[11px] font-semibold text-slate-600">Full Name</label>
                          <Input
                            required
                            value={editForm.fullName}
                            onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                            className="h-8 text-xs bg-white mt-0.5"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[11px] font-semibold text-slate-600">Email</label>
                            <Input
                              required
                              type="email"
                              value={editForm.email}
                              onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                              className="h-8 text-xs bg-white mt-0.5"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] font-semibold text-slate-600">Phone</label>
                            <Input
                              required
                              value={editForm.phone}
                              onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                              className="h-8 text-xs bg-white mt-0.5"
                            />
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[11px] font-semibold text-slate-600">Organisation</label>
                            <Input
                              value={editForm.organisation}
                              onChange={(e) => setEditForm({ ...editForm, organisation: e.target.value })}
                              className="h-8 text-xs bg-white mt-0.5"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] font-semibold text-slate-600">Order Quantity</label>
                            <Input
                              required
                              value={editForm.orderQuantity}
                              onChange={(e) => setEditForm({ ...editForm, orderQuantity: e.target.value })}
                              className="h-8 text-xs bg-white mt-0.5"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="text-[11px] font-semibold text-slate-600">Sizes Breakdown</label>
                          <Input
                            value={editForm.sizesBreakdown}
                            onChange={(e) => setEditForm({ ...editForm, sizesBreakdown: e.target.value })}
                            className="h-8 text-xs bg-white mt-0.5"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-semibold text-slate-600">Customer Instructions</label>
                          <Textarea
                            rows={2}
                            value={editForm.additionalNotes}
                            onChange={(e) => setEditForm({ ...editForm, additionalNotes: e.target.value })}
                            className="text-xs bg-white mt-0.5"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1.5 text-slate-700">
                        <p><strong>Name:</strong> {selectedEnquiry.fullName}</p>
                        <p><strong>Email:</strong> {selectedEnquiry.email}</p>
                        <p><strong>Phone:</strong> {selectedEnquiry.phone}</p>
                        <p><strong>Organisation:</strong> {selectedEnquiry.organisation || "—"}</p>
                        <p><strong>Order Quantity:</strong> {selectedEnquiry.orderQuantity}</p>
                        <p><strong>Sizes Breakdown:</strong> {selectedEnquiry.sizesBreakdown || "—"}</p>
                        <p className="whitespace-pre-wrap">
                          <strong>Customer Instructions:</strong> {selectedEnquiry.additionalNotes || "—"}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Product Specs + Status & Private Admin Notes */}
                  <div className="space-y-4">
                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                      <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">
                        Product &amp; Customization Specifications
                      </h4>
                      <p>
                        <strong>Category:</strong> {selectedEnquiry.productDetails?.category || "Custom Apparel"}
                      </p>
                      <p>
                        <strong>Style &amp; Material:</strong>{" "}
                        {selectedEnquiry.productDetails?.style || "Custom T-Shirt"} &bull;{" "}
                        {selectedEnquiry.productDetails?.material || "Cotton"}
                      </p>
                      <div className="space-y-1">
                        <strong>Selected Colours:</strong>
                        <div className="flex flex-wrap gap-2 mt-1">
                          {["body", "sleeves", "collar"].map((part) => {
                            const hex = selectedEnquiry.designConfiguration?.colors?.[part] || "#ffffff";
                            const cname = selectedEnquiry.designConfiguration?.colorsNames?.[part];
                            return (
                              <span
                                key={part}
                                className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-white border border-slate-200 rounded-full text-[11px]"
                              >
                                <span
                                  className="w-3 h-3 rounded-full border border-black/20"
                                  style={{ backgroundColor: hex }}
                                />
                                <span className="capitalize">{part}:</span>
                                <strong>{cname || hex}</strong>
                              </span>
                            );
                          })}
                        </div>
                      </div>
                      <p>
                        <strong>Customisation:</strong>{" "}
                        {selectedEnquiry.designConfiguration?.customisationSummary || "Standard"}
                      </p>
                    </div>

                    <div className="p-4 bg-amber-50/70 border border-amber-200 rounded-xl space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h4 className="font-bold text-amber-950 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5 text-amber-700" />
                          Admin Workflow &amp; Private Notes
                        </h4>
                      </div>
                      <div>
                        <label className="text-[11px] font-semibold text-amber-950">Enquiry Status</label>
                        <select
                          value={editForm.enquiryStatus}
                          onChange={(e) => setEditForm({ ...editForm, enquiryStatus: e.target.value })}
                          className="w-full h-9 px-2.5 mt-1 rounded-md border border-amber-300 bg-white text-xs font-semibold text-slate-900"
                        >
                          {ENQUIRY_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="text-[11px] font-semibold text-amber-950">
                          Private Internal Notes (visible to admins only)
                        </label>
                        <Textarea
                          rows={3}
                          placeholder="Add pricing quote notes, fabric sourcing details, or follow-up history..."
                          value={editForm.internalNotes}
                          onChange={(e) => setEditForm({ ...editForm, internalNotes: e.target.value })}
                          className="mt-1 text-xs bg-white border-amber-200"
                        />
                      </div>
                      <Button
                        type="submit"
                        disabled={savingDetail}
                        size="sm"
                        className="w-full h-9 bg-[#C8452A] hover:bg-[#B03820] text-white font-bold text-xs"
                      >
                        <Save className="w-3.5 h-3.5 mr-1.5" />
                        {savingDetail ? "Saving..." : "Save Status & Notes"}
                      </Button>
                    </div>
                  </div>
                </div>

                {/* Generated 4-Side Design Previews */}
                <div className="space-y-3">
                  <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4 text-[#C8452A]" />
                    Generated Design Previews ({(selectedEnquiry.generatedSampleUrls || []).length})
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {(selectedEnquiry.generatedSampleUrls || []).map((file: any, idx: number) => {
                      const viewUrl = getFileUrl(selectedEnquiry.id, file.storagePath, false);
                      const dlUrl = getFileUrl(selectedEnquiry.id, file.storagePath, true);
                      return (
                        <div
                          key={idx}
                          className="border border-slate-200 rounded-xl p-2 bg-slate-50 flex flex-col justify-between gap-2"
                        >
                          <button
                            type="button"
                            onClick={() => setPreviewImage({ src: viewUrl, label: file.label })}
                            className="cursor-pointer block w-full overflow-hidden rounded-lg border border-slate-100 bg-white"
                            title="Click to enlarge preview"
                          >
                            <img
                              src={viewUrl}
                              alt={file.label}
                              className="w-full h-36 object-contain hover:scale-105 transition-transform"
                            />
                          </button>
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-semibold text-[11px] truncate">{file.label}</span>
                            <a
                              href={dlUrl}
                              download={file.filename}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#C8452A] hover:underline"
                            >
                              <Download className="w-3 h-3" /> Save
                            </a>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Uploaded Reference Images */}
                {(selectedEnquiry.referenceImageUrls || []).length > 0 && (
                  <div className="space-y-3">
                    <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">
                      Customer Uploaded Logos &amp; Reference Images (
                      {selectedEnquiry.referenceImageUrls.length})
                    </h4>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {selectedEnquiry.referenceImageUrls.map((file: any, idx: number) => {
                        const viewUrl = getFileUrl(selectedEnquiry.id, file.storagePath, false);
                        const dlUrl = getFileUrl(selectedEnquiry.id, file.storagePath, true);
                        return (
                          <div
                            key={idx}
                            className="border border-slate-200 rounded-xl p-2 bg-slate-50 flex flex-col justify-between gap-2"
                          >
                            <button
                              type="button"
                              onClick={() => setPreviewImage({ src: viewUrl, label: file.label })}
                              className="cursor-pointer block w-full overflow-hidden rounded-lg border border-slate-100 bg-white"
                              title="Click to enlarge preview"
                            >
                              <img
                                src={viewUrl}
                                alt={file.label}
                                className="w-full h-32 object-contain hover:scale-105 transition-transform"
                              />
                            </button>
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-semibold text-[11px] truncate">{file.label}</span>
                              <a
                                href={dlUrl}
                                download={file.filename}
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#C8452A] hover:underline"
                              >
                                <Download className="w-3 h-3" /> Save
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
                <DialogTitle className="text-base">{previewImage.label}</DialogTitle>
              </DialogHeader>
              <div className="flex items-center justify-center bg-slate-50 rounded-xl border p-4">
                <img
                  src={previewImage.src}
                  alt={previewImage.label}
                  className="max-h-[70vh] w-auto object-contain rounded-lg"
                />
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
