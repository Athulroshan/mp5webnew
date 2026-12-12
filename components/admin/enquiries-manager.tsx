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
  X,
  Shirt,
  FileText,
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

const COLOR_PARTS = [
  { key: "body", label: "Body Colour" },
  { key: "sleeves", label: "Sleeve Colour" },
  { key: "collar", label: "Collar Colour" },
] as const;

function EnquiryAssetCard({
  file,
  enquiryId,
  onPreview,
  getFileUrl,
  showFilename = false,
}: {
  file: any;
  enquiryId: string;
  onPreview: (img: { src: string; label: string; downloadUrl: string; filename?: string }) => void;
  getFileUrl: (enquiryId: string, storagePath: string, download?: boolean) => string;
  showFilename?: boolean;
}) {
  const viewUrl = getFileUrl(enquiryId, file.storagePath, false);
  const dlUrl = getFileUrl(enquiryId, file.storagePath, true);
  const title = file.label || file.filename || "Design File";

  return (
    <div className="border border-[#E6D6BD] rounded-2xl p-3 bg-[#FAF6F0]/65 flex flex-col justify-between gap-3 transition-shadow hover:shadow-xs">
      <button
        type="button"
        onClick={() =>
          onPreview({
            src: viewUrl,
            label: title,
            downloadUrl: dlUrl,
            filename: file.filename,
          })
        }
        className="cursor-pointer block w-full overflow-hidden rounded-xl border border-[#E6D6BD] bg-white relative group"
        title="Click to preview larger"
      >
        <img
          src={viewUrl}
          alt={title}
          loading="lazy"
          className="w-full h-44 object-contain p-2 group-hover:scale-105 transition-transform"
        />
        <span className="absolute bottom-2 right-2 bg-black/65 text-white rounded-full p-1.5 shadow-xs">
          <ZoomIn className="w-3.5 h-3.5" />
        </span>
      </button>
      <div className="space-y-2 min-w-0">
        <div className="min-w-0 text-center">
          <p className="font-bold text-xs sm:text-sm text-[#1F1F1F] truncate">{title}</p>
          {showFilename && file.filename && (
            <p className="text-[11px] text-[#5C5650] truncate mt-0.5">{file.filename}</p>
          )}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() =>
              onPreview({
                src: viewUrl,
                label: title,
                downloadUrl: dlUrl,
                filename: file.filename,
              })
            }
            className="py-1.5 px-2 rounded-lg bg-white border border-slate-300 hover:border-[#1F1F1F] text-xs font-semibold text-[#1F1F1F] flex items-center justify-center gap-1 cursor-pointer transition-colors"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Preview</span>
          </button>
          <a
            href={dlUrl}
            download={file.filename}
            className="py-1.5 px-2 rounded-lg bg-white border border-[#E6D6BD] hover:border-[#C8452A] text-xs font-bold text-[#C8452A] flex items-center justify-center gap-1 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download</span>
          </a>
        </div>
      </div>
    </div>
  );
}

export default function EnquiriesManager() {
  const [enquiries, setEnquiries] = useState<any[]>([]);
  const [stats, setStats] = useState<EnquiryStats>({
    total: 0,
    byStatus: Object.fromEntries(ENQUIRY_STATUSES.map((s) => [s, 0])),
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    totalFiltered: 0,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false,
  });

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const [selectedEnquiry, setSelectedEnquiry] = useState<any | null>(null);
  const [previewImage, setPreviewImage] = useState<{
    src: string;
    label: string;
    downloadUrl?: string;
    filename?: string;
  } | null>(null);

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
      params.set("page", String(page));
      params.set("limit", "20");
      if (debouncedSearch.trim()) params.set("q", debouncedSearch.trim());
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
      if (json.pagination) {
        setPagination(json.pagination);
      }
      if (json.stats) {
        setStats(json.stats);
      }
    } catch (err: any) {
      setError(err?.message || "Could not load customer enquiries");
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, statusFilter, dateFrom, dateTo, page]);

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
                Custom Studio Enquiries ({pagination.totalFiltered || enquiries.length})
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
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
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
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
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
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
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
              {loading && enquiries.length === 0 ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <TableRow key={`skeleton-${idx}`}>
                    <TableCell className="py-4">
                      <div className="h-4 w-24 rounded bg-slate-200 animate-pulse" />
                    </TableCell>
                    <TableCell className="py-4">
                      <div className="h-4 w-32 rounded bg-slate-200 animate-pulse" />
                    </TableCell>
                    <TableCell className="py-4">
                      <div className="h-4 w-40 rounded bg-slate-200 animate-pulse" />
                    </TableCell>
                    <TableCell className="py-4">
                      <div className="h-4 w-24 rounded bg-slate-200 animate-pulse" />
                    </TableCell>
                    <TableCell className="py-4">
                      <div className="h-4 w-24 rounded bg-slate-200 animate-pulse" />
                    </TableCell>
                    <TableCell className="py-4">
                      <div className="h-9 w-28 rounded bg-slate-200 animate-pulse" />
                    </TableCell>
                    <TableCell className="py-4 text-right">
                      <div className="h-9 w-28 ml-auto rounded bg-slate-200 animate-pulse" />
                    </TableCell>
                  </TableRow>
                ))
              ) : enquiries.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-14 text-sm text-slate-500">
                    No customer enquiries found matching your filter.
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

          {pagination.totalPages > 1 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3.5 border-t border-slate-200 bg-slate-50/70 text-xs sm:text-sm text-slate-600">
              <span>
                Page <strong>{pagination.page}</strong> of{" "}
                <strong>{pagination.totalPages}</strong> ({pagination.totalFiltered} matching)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!pagination.hasPrevPage || loading}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-9 px-3.5 font-semibold cursor-pointer"
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!pagination.hasNextPage || loading}
                  onClick={() => setPage((p) => p + 1)}
                  className="h-9 px-3.5 font-semibold cursor-pointer"
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── Easy Customer Enquiry Details Modal ─────────────────────────────── */}
      <Dialog
        open={Boolean(selectedEnquiry)}
        onOpenChange={(open) => !open && setSelectedEnquiry(null)}
      >
        <DialogContent
          showCloseButton={false}
          className="w-[calc(100vw-1rem)] sm:w-[calc(100vw-2.5rem)] max-w-5xl sm:max-w-5xl max-h-[92vh] overflow-y-auto overflow-x-hidden bg-[#FAF6F0] border-[#E6D6BD] p-0 shadow-2xl"
        >
          {selectedEnquiry && (
            <>
              {/* A. Enquiry Header */}
              <DialogHeader className="sticky top-0 z-20 bg-[#FFFDF9] border-b border-[#E6D6BD] px-4 py-4 sm:px-6 sm:py-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <DialogTitle className="text-xl sm:text-2xl font-extrabold text-[#1F1F1F] break-words">
                        {selectedEnquiry.fullName}
                      </DialogTitle>
                      {statusBadge(selectedEnquiry.enquiryStatus)}
                    </div>
                    <DialogDescription className="text-xs sm:text-sm text-[#5A534C] flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="inline-flex items-center gap-1.5">
                        <span>Ref ID:</span>
                        <strong className="font-mono text-[#1F1F1F] bg-[#F3E6D3] px-2 py-0.5 rounded-md border border-[#E6D6BD]">
                          {selectedEnquiry.enquiryNumber}
                        </strong>
                      </span>
                      <span className="hidden sm:inline text-[#C8B9A6]">&bull;</span>
                      <span>Received: {formatReadableDate(selectedEnquiry.createdAt)}</span>
                    </DialogDescription>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setEditMode((v) => !v)}
                      className="h-9 px-3.5 text-xs sm:text-sm font-semibold bg-white border-[#DFCBB2] hover:border-[#C8452A] text-[#1F1F1F] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5 mr-1.5 text-[#C8452A]" />
                      {editMode ? "Cancel Editing" : "Edit Customer Info"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setSelectedEnquiry(null)}
                      aria-label="Close enquiry details"
                      className="h-9 px-3 text-xs sm:text-sm font-semibold bg-white border-[#DFCBB2] hover:bg-[#F7EFE3] text-[#4A4540] cursor-pointer"
                    >
                      <X className="w-4 h-4 mr-1" />
                      Close
                    </Button>
                  </div>
                </div>
              </DialogHeader>

              <form onSubmit={handleSaveDetailChanges} className="p-4 sm:p-6 space-y-5 text-sm">
                {saveNotice && (
                  <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 flex items-center gap-2.5 font-bold text-sm shadow-2xs">
                    <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600" />
                    <span>{saveNotice}</span>
                  </div>
                )}

                {/* B & C: Structured Responsive Top Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  {/* B. Customer & Order Information */}
                  <section className="lg:col-span-7 bg-white border border-[#E6D6BD] rounded-2xl p-5 sm:p-6 shadow-xs space-y-5 min-w-0">
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#F3EAE0]">
                      <h4 className="font-extrabold text-[#1F1F1F] text-base sm:text-lg">
                        Customer &amp; Order Information
                      </h4>
                      {editMode && (
                        <span className="text-xs font-bold text-[#C8452A] bg-[#C8452A]/10 px-2.5 py-0.5 rounded-full">
                          Editing Mode
                        </span>
                      )}
                    </div>

                    {editMode ? (
                      <div className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          <div>
                            <label className="text-xs font-bold text-[#4A4540]">Customer Name</label>
                            <Input
                              required
                              value={editForm.fullName}
                              onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                              className="h-10 text-sm bg-white border-[#DFCBB2] mt-1"
                            />
                          </div>
                          <div>
                            <label className="text-xs font-bold text-[#4A4540]">Phone Number</label>
                            <Input
                              required
                              value={editForm.phone}
                              onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                              className="h-10 text-sm bg-white border-[#DFCBB2] mt-1"
                            />
                          </div>
                          <div>
                            <label className="text-xs font-bold text-[#4A4540]">Email Address</label>
                            <Input
                              required
                              type="email"
                              value={editForm.email}
                              onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                              className="h-10 text-sm bg-white border-[#DFCBB2] mt-1"
                            />
                          </div>
                          <div>
                            <label className="text-xs font-bold text-[#4A4540]">Company / School</label>
                            <Input
                              value={editForm.organisation}
                              onChange={(e) => setEditForm({ ...editForm, organisation: e.target.value })}
                              className="h-10 text-sm bg-white border-[#DFCBB2] mt-1"
                            />
                          </div>
                          <div>
                            <label className="text-xs font-bold text-[#4A4540]">Order Quantity</label>
                            <Input
                              required
                              value={editForm.orderQuantity}
                              onChange={(e) => setEditForm({ ...editForm, orderQuantity: e.target.value })}
                              className="h-10 text-sm bg-white border-[#DFCBB2] mt-1"
                            />
                          </div>
                          <div>
                            <label className="text-xs font-bold text-[#4A4540]">Sizes Needed</label>
                            <Input
                              value={editForm.sizesBreakdown}
                              onChange={(e) => setEditForm({ ...editForm, sizesBreakdown: e.target.value })}
                              className="h-10 text-sm bg-white border-[#DFCBB2] mt-1"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="text-xs font-bold text-[#4A4540]">
                            Customer Message / Requirements
                          </label>
                          <Textarea
                            rows={3}
                            value={editForm.additionalNotes}
                            onChange={(e) => setEditForm({ ...editForm, additionalNotes: e.target.value })}
                            className="text-sm bg-white border-[#DFCBB2] mt-1"
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 pt-1">
                          <Button
                            type="submit"
                            disabled={savingDetail}
                            className="h-10 px-4 bg-[#C8452A] hover:bg-[#B03820] text-white font-bold text-sm cursor-pointer"
                          >
                            <Save className="w-4 h-4 mr-1.5" />
                            {savingDetail ? "Saving..." : "Save Customer Info"}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => setEditMode(false)}
                            className="h-10 px-4 border-[#DFCBB2] text-[#4A4540] cursor-pointer"
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-5">
                        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
                          <div className="min-w-0">
                            <dt className="text-[11px] font-bold uppercase tracking-wider text-[#7A746E]">
                              Customer Name
                            </dt>
                            <dd className="text-sm sm:text-[15px] font-bold text-[#1F1F1F] mt-0.5 break-words">
                              {selectedEnquiry.fullName}
                            </dd>
                          </div>

                          <div className="min-w-0">
                            <dt className="text-[11px] font-bold uppercase tracking-wider text-[#7A746E]">
                              Phone Number
                            </dt>
                            <dd className="mt-0.5">
                              <a
                                href={`tel:${selectedEnquiry.phone}`}
                                className="inline-flex items-center gap-1.5 text-sm sm:text-[15px] text-[#C8452A] font-bold hover:underline break-all"
                              >
                                <Phone className="w-3.5 h-3.5 shrink-0" />
                                {selectedEnquiry.phone}
                              </a>
                            </dd>
                          </div>

                          <div className="min-w-0">
                            <dt className="text-[11px] font-bold uppercase tracking-wider text-[#7A746E]">
                              Email Address
                            </dt>
                            <dd className="mt-0.5 min-w-0">
                              <a
                                href={`mailto:${selectedEnquiry.email}`}
                                className="inline-flex items-center gap-1.5 text-sm sm:text-[15px] text-[#C8452A] font-semibold hover:underline break-all"
                              >
                                <Mail className="w-3.5 h-3.5 shrink-0" />
                                {selectedEnquiry.email}
                              </a>
                            </dd>
                          </div>

                          <div className="min-w-0">
                            <dt className="text-[11px] font-bold uppercase tracking-wider text-[#7A746E]">
                              Company / School
                            </dt>
                            <dd className="text-sm sm:text-[15px] font-medium text-[#1F1F1F] mt-0.5 break-words">
                              {selectedEnquiry.organisation || (
                                <span className="text-[#7A746E] font-normal">Not entered</span>
                              )}
                            </dd>
                          </div>

                          <div className="min-w-0">
                            <dt className="text-[11px] font-bold uppercase tracking-wider text-[#7A746E]">
                              Order Quantity
                            </dt>
                            <dd className="mt-1">
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-[#FAF6F0] border border-[#E6D6BD] text-sm font-extrabold text-[#1F1F1F]">
                                {selectedEnquiry.orderQuantity}
                              </span>
                            </dd>
                          </div>

                          <div className="sm:col-span-2 min-w-0 pt-1 border-t border-[#F3EAE0]">
                            <dt className="text-[11px] font-bold uppercase tracking-wider text-[#7A746E] mb-1.5">
                              Sizes Needed
                            </dt>
                            <dd>
                              {selectedEnquiry.sizeSystem === "standard" ||
                              selectedEnquiry.sizeSystem === "inch" ? (
                                <div className="space-y-2">
                                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#FAF6F0] border border-[#E6D6BD] text-xs font-bold text-[#1F1F1F]">
                                    {SIZE_SYSTEM_CONFIG[selectedEnquiry.sizeSystem as SizeSystem].label}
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
                                              : "bg-[#FAF6F0]/60 border-slate-200 text-slate-400"
                                          }`}
                                        >
                                          {sz}: {q}
                                        </span>
                                      );
                                    })}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-sm font-medium text-[#1F1F1F] break-words">
                                  {selectedEnquiry.sizesBreakdown || (
                                    <span className="text-[#7A746E] font-normal">Not specified</span>
                                  )}
                                </span>
                              )}
                            </dd>
                          </div>
                        </dl>

                        <div className="pt-1 border-t border-[#F3EAE0]">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[#7A746E] block mb-1.5">
                            Customer Message / Requirements
                          </span>
                          <div className="p-3.5 bg-[#FAF6F0]/80 border border-[#E6D6BD]/80 rounded-xl text-sm text-[#1F1F1F] whitespace-pre-wrap break-words leading-relaxed">
                            {selectedEnquiry.additionalNotes || (
                              <span className="text-[#7A746E]">No extra notes provided.</span>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </section>

                  {/* C. Enquiry Management */}
                  <section className="lg:col-span-5 bg-[#FFFDF9] border border-[#DFCBB2] rounded-2xl p-5 sm:p-6 shadow-xs space-y-4 min-w-0">
                    <div className="pb-3 border-b border-[#EFE6D8] space-y-1">
                      <h4 className="font-extrabold text-[#1F1F1F] text-base sm:text-lg flex items-center gap-2">
                        <Lock className="w-4 h-4 text-[#C8452A] shrink-0" />
                        <span>Enquiry Management</span>
                      </h4>
                      <p className="text-xs text-[#7A746E] font-medium">
                        Private staff workspace — customers cannot see internal notes or status edits.
                      </p>
                    </div>

                    <div>
                      <label
                        htmlFor="detail-enquiry-status"
                        className="text-xs font-bold uppercase tracking-wider text-[#4A4540] block mb-1.5"
                      >
                        Update Enquiry Status
                      </label>
                      <select
                        id="detail-enquiry-status"
                        value={editForm.enquiryStatus}
                        onChange={(e) => setEditForm({ ...editForm, enquiryStatus: e.target.value })}
                        className="w-full h-11 px-3 rounded-xl border border-[#DFCBB2] bg-white text-sm font-bold text-[#1F1F1F] cursor-pointer focus:border-[#C8452A] focus:outline-none"
                      >
                        {ENQUIRY_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="detail-internal-notes"
                        className="text-xs font-bold uppercase tracking-wider text-[#4A4540] block mb-1.5"
                      >
                        Internal Staff Notes <span className="normal-case font-normal text-[#7A746E]">(Private)</span>
                      </label>
                      <Textarea
                        id="detail-internal-notes"
                        rows={5}
                        placeholder="Write private follow-up notes here (e.g., called customer, price quoted, delivery timeline)..."
                        value={editForm.internalNotes}
                        onChange={(e) => setEditForm({ ...editForm, internalNotes: e.target.value })}
                        className="text-sm bg-white border-[#DFCBB2] focus-visible:border-[#C8452A] min-h-[120px]"
                      />
                    </div>

                    <Button
                      type="submit"
                      disabled={savingDetail}
                      className="w-full h-11 bg-[#C8452A] hover:bg-[#B03820] text-white font-bold text-sm cursor-pointer shadow-xs rounded-xl"
                    >
                      <Save className="w-4 h-4 mr-2" />
                      {savingDetail ? "Saving Changes..." : "Save Status & Notes"}
                    </Button>
                  </section>
                </div>

                {/* D. T-Shirt Style & Colours */}
                <section className="bg-white border border-[#E6D6BD] rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
                  <div className="pb-3 border-b border-[#F3EAE0]">
                    <h4 className="font-extrabold text-[#1F1F1F] text-base sm:text-lg flex items-center gap-2">
                      <Shirt className="w-4 h-4 text-[#C8452A] shrink-0" />
                      <span>T-Shirt Style &amp; Colours</span>
                    </h4>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-start">
                    <div className="min-w-0">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#7A746E] block">
                        T-Shirt Style
                      </span>
                      <span className="text-sm font-bold text-[#1F1F1F] mt-1 block">
                        {selectedEnquiry.productDetails?.style || "Custom T-Shirt"}
                      </span>
                    </div>

                    {selectedEnquiry.productDetails?.material && (
                      <div className="min-w-0">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#7A746E] block">
                          Fabric Details
                        </span>
                        <span className="text-sm font-medium text-[#1F1F1F] mt-1 block break-words">
                          {selectedEnquiry.productDetails.material}
                        </span>
                      </div>
                    )}

                    {COLOR_PARTS.map(({ key, label }) => {
                      const hex = selectedEnquiry.designConfiguration?.colors?.[key] || "#ffffff";
                      const cname = selectedEnquiry.designConfiguration?.colorsNames?.[key];
                      return (
                        <div key={key} className="min-w-0">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[#7A746E] block">
                            {label}
                          </span>
                          <div className="flex items-center gap-2.5 mt-1">
                            <span
                              className="w-6 h-6 rounded-lg border border-black/15 shadow-2xs shrink-0"
                              style={{ backgroundColor: hex }}
                              aria-hidden="true"
                            />
                            <div className="min-w-0">
                              <span className="text-sm font-bold text-[#1F1F1F] block truncate">
                                {cname || hex}
                              </span>
                              {cname && cname !== hex && (
                                <span className="text-[11px] font-mono text-[#7A746E] block">
                                  {hex}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {Array.isArray(selectedEnquiry.designConfiguration?.placedElements) &&
                    selectedEnquiry.designConfiguration.placedElements.length > 0 && (
                      <div className="pt-3 border-t border-[#F3EAE0]">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#7A746E] block mb-2">
                          Added Logos &amp; Custom Text
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {selectedEnquiry.designConfiguration.placedElements.map(
                            (el: any, i: number) => (
                              <div
                                key={i}
                                className="flex items-start gap-2.5 p-2.5 rounded-xl bg-[#FAF6F0]/75 border border-[#E6D6BD]/80 text-xs text-[#4A4540] min-w-0"
                              >
                                <span className="font-bold uppercase text-[10px] px-2 py-0.5 rounded bg-white border border-[#E6D6BD] text-[#1F1F1F] shrink-0">
                                  {el.view}
                                </span>
                                {el.type === "text" ? (
                                  <span className="whitespace-pre-line font-semibold text-[#1F1F1F] break-words min-w-0">
                                    {el.text || ""}
                                  </span>
                                ) : (
                                  <span className="font-semibold text-[#1F1F1F]">Customer Logo</span>
                                )}
                              </div>
                            )
                          )}
                        </div>
                      </div>
                    )}
                </section>

                {/* E. Design Pictures */}
                <section className="bg-white border border-[#E6D6BD] rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#F3EAE0]">
                    <h4 className="font-extrabold text-[#1F1F1F] text-base sm:text-lg flex items-center gap-2">
                      <ImageIcon className="w-5 h-5 text-[#C8452A] shrink-0" />
                      <span>
                        Design Pictures ({(selectedEnquiry.generatedSampleUrls || []).length})
                      </span>
                    </h4>
                    <span className="text-xs text-[#7A746E]">
                      Click any picture to preview larger
                    </span>
                  </div>

                  {(selectedEnquiry.generatedSampleUrls || []).length === 0 ? (
                    <p className="text-sm text-[#7A746E]">No design pictures attached.</p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      {selectedEnquiry.generatedSampleUrls.map((file: any, idx: number) => (
                        <EnquiryAssetCard
                          key={idx}
                          file={file}
                          enquiryId={selectedEnquiry.id}
                          onPreview={setPreviewImage}
                          getFileUrl={getFileUrl}
                        />
                      ))}
                    </div>
                  )}
                </section>

                {/* F. Uploaded Files */}
                {(selectedEnquiry.referenceImageUrls || []).length > 0 && (
                  <section className="bg-white border border-[#E6D6BD] rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#F3EAE0]">
                      <h4 className="font-extrabold text-[#1F1F1F] text-base sm:text-lg flex items-center gap-2">
                        <FileText className="w-5 h-5 text-[#C8452A] shrink-0" />
                        <span>
                          Uploaded Files ({selectedEnquiry.referenceImageUrls.length})
                        </span>
                      </h4>
                      <span className="text-xs text-[#7A746E]">
                        Customer logos &amp; reference artwork
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      {selectedEnquiry.referenceImageUrls.map((file: any, idx: number) => (
                        <EnquiryAssetCard
                          key={idx}
                          file={file}
                          enquiryId={selectedEnquiry.id}
                          onPreview={setPreviewImage}
                          getFileUrl={getFileUrl}
                          showFilename
                        />
                      ))}
                    </div>
                  </section>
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
        <DialogContent
          showCloseButton={false}
          className="w-[calc(100vw-1.5rem)] max-w-4xl sm:max-w-4xl bg-[#FFFDF9] border-[#E6D6BD] p-4 sm:p-6"
        >
          {previewImage && (
            <>
              <DialogHeader className="pb-3 border-b border-[#EFE6D8]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <DialogTitle className="text-base sm:text-lg font-extrabold text-[#1F1F1F] truncate">
                      {previewImage.label}
                    </DialogTitle>
                    {previewImage.filename && (
                      <DialogDescription className="text-xs text-[#7A746E] truncate">
                        {previewImage.filename}
                      </DialogDescription>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {previewImage.downloadUrl && (
                      <a
                        href={previewImage.downloadUrl}
                        download={previewImage.filename}
                        className="h-9 px-3 rounded-lg bg-white border border-[#E6D6BD] hover:border-[#C8452A] text-xs font-bold text-[#C8452A] inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download</span>
                      </a>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setPreviewImage(null)}
                      className="h-9 px-3 text-xs font-bold bg-white border-[#DFCBB2] text-[#4A4540] cursor-pointer"
                    >
                      <X className="w-4 h-4 mr-1" />
                      Close
                    </Button>
                  </div>
                </div>
              </DialogHeader>
              <div className="flex items-center justify-center bg-white rounded-2xl border border-[#E6D6BD] p-4">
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
