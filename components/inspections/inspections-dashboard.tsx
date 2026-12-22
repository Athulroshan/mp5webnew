"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Building,
  Calendar,
  CheckCircle,
  Clock,
  Download,
  FileEdit,
  FileSpreadsheet,
  History,
  Layers,
  Lock,
  PauseCircle,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  User,
  UserCheck,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { formatRoleTitle, isAdminRole } from "@/lib/roles";

export interface QAUser {
  id: string;
  name: string;
  email: string;
  role: string;
}

type StatusFilter = "all" | "NOT STARTED" | "IN PROGRESS" | "ON HOLD" | "COMPLETED";

const STATUS_TABS: { label: string; value: StatusFilter }[] = [
  { label: "All Inspections", value: "all" },
  { label: "Not Started", value: "NOT STARTED" },
  { label: "In Progress", value: "IN PROGRESS" },
  { label: "On Hold", value: "ON HOLD" },
  { label: "Completed", value: "COMPLETED" },
];

const STATUS_BADGE_MAP: Record<string, string> = {
  "NOT STARTED": "bg-slate-100 text-slate-800 border-slate-300",
  "IN PROGRESS": "bg-sky-100 text-sky-900 border-sky-300",
  "ON HOLD": "bg-amber-100 text-amber-900 border-amber-300",
  COMPLETED: "bg-emerald-100 text-emerald-900 border-emerald-300",
};

function formatDateTime(val?: string | null) {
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

export default function InspectionsDashboard({
  currentUser,
}: {
  currentUser: QAUser;
}) {
  const router = useRouter();
  const isAdmin = isAdminRole(currentUser.role);

  const [inspections, setInspections] = useState<any[]>([]);
  const [inspectors, setInspectors] = useState<
    Array<{ id: string; name: string; email: string }>
  >([]);
  const [summary, setSummary] = useState({
    total: 0,
    notStarted: 0,
    inProgress: 0,
    onHold: 0,
    completed: 0,
  });
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState<StatusFilter>("all");

  // Create New Inspection Dialog (always starts in NOT STARTED)
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [createForm, setCreateForm] = useState({
    inspectionNumber: "",
    factoryName: "",
    buyerBrand: "",
    poNumber: "",
    productDescription: "",
    assignedInspectorId: isAdmin ? "" : currentUser.id,
  });

  // Put On Hold Modal
  const [holdTarget, setHoldTarget] = useState<any | null>(null);
  const [holdReason, setHoldReason] = useState("");

  // Admin Reopen Completed Report Modal
  const [reopenTarget, setReopenTarget] = useState<any | null>(null);
  const [reopenReason, setReopenReason] = useState("");

  // History & Activity Trail Modal
  const [selectedHistoryItem, setSelectedHistoryItem] = useState<any | null>(null);

  const getAuthHeaders = (): Record<string, string> => {
    if (typeof window === "undefined") return {};
    const token = localStorage.getItem("auth_token");
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  const fetchInspections = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch("/api/inspections?status=all", {
        headers: getAuthHeaders(),
        credentials: "include",
        cache: "no-store",
      });
      if (res.status === 401) {
        router.push("/login?redirect=/inspections");
        return;
      }
      const data = await res.json();
      if (data.inspections) {
        setInspections(data.inspections);
      }
      if (data.summary) {
        setSummary(data.summary);
      }
      setErrorBanner(null);
    } catch (err: any) {
      if (!silent) setErrorBanner(err?.message || "Failed to load inspections.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    fetchInspections(false);
    if (isAdmin) {
      fetch("/api/admin/monitoring", {
        headers: getAuthHeaders(),
        credentials: "include",
        cache: "no-store",
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.inspectors) setInspectors(d.inspectors);
        })
        .catch(() => null);
    }
  }, [fetchInspections, isAdmin]);

  // Synchronized live refresh every 8 seconds while tab is visible
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchInspections(true);
      }
    }, 8000);
    return () => clearInterval(id);
  }, [fetchInspections]);

  const handleOpenCreateDialog = async () => {
    setCreateError("");
    setCreateForm({
      inspectionNumber: "",
      factoryName: "",
      buyerBrand: "",
      poNumber: "",
      productDescription: "",
      assignedInspectorId: isAdmin ? "" : currentUser.id,
    });
    setCreateDialogOpen(true);

    try {
      const res = await fetch("/api/inspections/next-number", {
        headers: getAuthHeaders(),
        credentials: "include",
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        if (data.nextNumber) {
          setCreateForm((prev) => ({ ...prev, inspectionNumber: data.nextNumber }));
        }
      }
    } catch {
      // keep manual entry available
    }
  };

  const handleCreateNotStarted = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creating) return;
    if (!createForm.inspectionNumber.trim()) {
      setCreateError("Please enter a valid Report Number.");
      return;
    }

    setCreating(true);
    setCreateError("");
    try {
      const res = await fetch("/api/inspections", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        credentials: "include",
        cache: "no-store",
        body: JSON.stringify({
          action: "create",
          inspectionNumber: createForm.inspectionNumber.trim(),
          factoryName: createForm.factoryName.trim(),
          buyerBrand: createForm.buyerBrand.trim(),
          poNumber: createForm.poNumber.trim(),
          productDescription: createForm.productDescription.trim(),
          assignedInspectorId: createForm.assignedInspectorId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Could not create inspection.");
      }

      setCreateDialogOpen(false);
      await fetchInspections(false);
    } catch (err: any) {
      setCreateError(err?.message || "Failed to create inspection.");
    } finally {
      setCreating(false);
    }
  };

  const handleStatusAction = async (
    id: string,
    action: "start" | "hold" | "resume",
    extra?: { reason?: string; navigateAfter?: boolean }
  ) => {
    setBusyId(id);
    setErrorBanner(null);
    try {
      const res = await fetch(`/api/inspections/${id}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        credentials: "include",
        cache: "no-store",
        body: JSON.stringify({ action, reason: extra?.reason || "" }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to update inspection status");
      }

      if (extra?.navigateAfter) {
        router.push(`/inspections/${id}`);
        return;
      }
      await fetchInspections(false);
    } catch (err: any) {
      setErrorBanner(err?.message || "Status update failed");
    } finally {
      setBusyId(null);
    }
  };

  const handleReopenSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reopenTarget || !reopenReason.trim()) return;
    setBusyId(reopenTarget.id);
    try {
      const res = await fetch(`/api/inspections/${reopenTarget.id}/reopen`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        credentials: "include",
        cache: "no-store",
        body: JSON.stringify({ changeReason: reopenReason.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to reopen completed inspection.");
      }
      setReopenTarget(null);
      setReopenReason("");
      await fetchInspections(false);
    } catch (err: any) {
      setErrorBanner(err?.message || "Could not reopen inspection.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this inspection record?")) return;
    try {
      const res = await fetch(`/api/inspections/${id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
        credentials: "include",
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorBanner(data.error || "Failed to delete inspection");
        return;
      }
      await fetchInspections(false);
    } catch (err: any) {
      setErrorBanner(err?.message || "Failed to delete inspection");
    }
  };

  const filtered = inspections.filter((item) => {
    if (filterStatus !== "all" && item.status !== filterStatus) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      item.inspectionNumber?.toLowerCase().includes(q) ||
      item.poNumber?.toLowerCase().includes(q) ||
      item.factoryName?.toLowerCase().includes(q) ||
      item.buyerBrand?.toLowerCase().includes(q) ||
      item.styleNumber?.toLowerCase().includes(q) ||
      item.assignedInspectorName?.toLowerCase().includes(q) ||
      item.inspectorName?.toLowerCase().includes(q) ||
      item.createdByName?.toLowerCase().includes(q) ||
      item.createdByEmail?.toLowerCase().includes(q) ||
      (item.createdByRole && formatRoleTitle(item.createdByRole).toLowerCase().includes(q))
    );
  });

  return (
    <div className="min-h-screen bg-[#FBF3E8] text-[#1F1F1F] py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="bg-white p-6 sm:p-8 rounded-[24px] border border-[#E8DAC8] shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="eyebrow-label flex items-center gap-1.5">
                <FileSpreadsheet className="w-4 h-4 text-[#C8452A]" />
                MPSS QA DASHBOARD
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-[#F3E6D3] text-[#1F1F1F] border border-[#E8DAC8]">
                {isAdmin ? "Admin Repository (All Reports)" : `Inspector: ${currentUser.name}`}
              </span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[#1F1F1F]">
              QA Inspection <span className="text-[#C8452A]">Workflow &amp; Reports</span>
            </h1>
            <p className="text-xs sm:text-sm text-[#4A4540] mt-1.5">
              {isAdmin
                ? "Central repository of all inspections across QA Inspectors, synchronized with Inspection Monitoring."
                : "View your assigned or created inspections, explicitly start inspections when ready, pause On Hold, or submit final reports."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isAdmin && (
              <>
                <Link
                  href="/admin/inspection-enquiries"
                  className="min-h-[42px] px-4 py-2 rounded-full bg-[#F3E6D3] hover:bg-[#EBDBC4] border border-[#E8DAC8] text-xs font-bold text-[#1F1F1F] inline-flex items-center gap-1.5 transition-colors"
                >
                  <span>Inspection Enquiries</span>
                </Link>
                <Link
                  href="/admin/monitoring"
                  className="min-h-[42px] px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-colors"
                >
                  <Activity className="w-4 h-4" />
                  <span>Inspection Monitoring</span>
                </Link>
              </>
            )}

            <button
              type="button"
              onClick={handleOpenCreateDialog}
              className="btn-pill-primary min-h-[44px] px-6 cursor-pointer inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm font-bold"
            >
              <Plus className="w-4 h-4" />
              <span>Create New Inspection</span>
            </button>
          </div>
        </div>

        {errorBanner && (
          <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-sm text-red-700 font-semibold flex items-center justify-between gap-3">
            <span>{errorBanner}</span>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="text-xs underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* 5 Real Database Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
          <div className="bg-white p-4 sm:p-5 rounded-[20px] border border-[#E8DAC8] shadow-xs flex items-center gap-3">
            <div className="p-2.5 bg-[#F7ECE9] text-[#C8452A] rounded-xl shrink-0">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-[#5C5650]">Total Inspections</p>
              <p className="text-2xl font-black text-[#1F1F1F]">{summary.total}</p>
            </div>
          </div>

          <div className="bg-white p-4 sm:p-5 rounded-[20px] border border-[#E8DAC8] shadow-xs flex items-center gap-3">
            <div className="p-2.5 bg-slate-100 text-slate-700 rounded-xl shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-[#5C5650]">Not Started</p>
              <p className="text-2xl font-black text-slate-900">{summary.notStarted}</p>
            </div>
          </div>

          <div className="bg-white p-4 sm:p-5 rounded-[20px] border border-[#E8DAC8] shadow-xs flex items-center gap-3">
            <div className="p-2.5 bg-sky-100 text-sky-700 rounded-xl shrink-0">
              <Play className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-[#5C5650]">In Progress</p>
              <p className="text-2xl font-black text-sky-900">{summary.inProgress}</p>
            </div>
          </div>

          <div className="bg-white p-4 sm:p-5 rounded-[20px] border border-[#E8DAC8] shadow-xs flex items-center gap-3">
            <div className="p-2.5 bg-amber-100 text-amber-800 rounded-xl shrink-0">
              <PauseCircle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-[#5C5650]">On Hold</p>
              <p className="text-2xl font-black text-amber-900">{summary.onHold}</p>
            </div>
          </div>

          <div className="bg-white p-4 sm:p-5 rounded-[20px] border border-[#E8DAC8] shadow-xs flex items-center gap-3 col-span-2 sm:col-span-1">
            <div className="p-2.5 bg-[#EFF3EB] text-[#4A5B38] rounded-xl shrink-0">
              <CheckCircle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-[#5C5650]">Completed</p>
              <p className="text-2xl font-black text-[#4A5B38]">{summary.completed}</p>
            </div>
          </div>
        </div>

        {/* Status Filter Tabs & Search */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-4 rounded-[20px] border border-[#E8DAC8] shadow-xs">
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#F3E6D3] rounded-2xl border border-[#E8DAC8]">
            {STATUS_TABS.map((tab) => {
              const count =
                tab.value === "all"
                  ? summary.total
                  : tab.value === "NOT STARTED"
                  ? summary.notStarted
                  : tab.value === "IN PROGRESS"
                  ? summary.inProgress
                  : tab.value === "ON HOLD"
                  ? summary.onHold
                  : summary.completed;
              const isActive = filterStatus === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setFilterStatus(tab.value)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    isActive
                      ? "bg-[#C8452A] text-white shadow-xs"
                      : "text-[#4A4540] hover:text-[#1F1F1F]"
                  }`}
                >
                  {tab.label} ({count})
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5 w-full lg:w-auto">
            <div className="relative flex-1 lg:w-72">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5C5650]" />
              <input
                type="text"
                aria-label="Search inspections"
                placeholder="Search ID, PO #, factory, creator, inspector..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full text-xs pl-10 pr-4 py-2.5 bg-[#FBF3E8]/60 border border-[#E8DAC8] rounded-full focus:outline-none focus:ring-2 focus:ring-[#C8452A]"
              />
            </div>
            <button
              type="button"
              onClick={() => fetchInspections(false)}
              title="Refresh inspections"
              aria-label="Refresh inspections"
              className="p-2.5 rounded-full bg-[#F3E6D3] hover:bg-[#EBDBC4] border border-[#E8DAC8] text-[#1F1F1F] cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* Inspections Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="bg-white rounded-[24px] border border-[#E8DAC8] p-6 space-y-4 animate-pulse"
              >
                <div className="h-5 w-32 bg-[#F3E6D3] rounded-full" />
                <div className="h-4 w-48 bg-[#F3E6D3] rounded" />
                <div className="h-20 bg-[#F3E6D3]/60 rounded-xl" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 bg-white rounded-[24px] border border-[#E8DAC8] text-center p-6">
            <div className="p-4 bg-[#F3E6D3] text-[#C8452A] rounded-full mb-4">
              <FileSpreadsheet className="w-8 h-8" />
            </div>
            <h2 className="text-base font-bold text-[#1F1F1F]">No Inspections Found</h2>
            <p className="text-xs text-[#5C5650] max-w-sm mt-1 mb-6">
              Create a new inspection (starts as Not Started) or clear filters to see existing records.
            </p>
            <button
              type="button"
              onClick={handleOpenCreateDialog}
              className="btn-pill-primary text-xs py-2.5 px-6 cursor-pointer"
            >
              Create New Inspection
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((item) => {
              const status = item.status || "NOT STARTED";
              const isBusy = busyId === item.id;
              return (
                <div
                  key={item.id}
                  className="bg-white border border-[#E8DAC8] rounded-[24px] p-6 shadow-xs hover:border-[#C8452A] transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-xs font-extrabold text-[#C8452A] bg-[#F7ECE9] px-2.5 py-1 rounded-full truncate">
                          {item.inspectionNumber}
                        </span>
                        <span className="text-[10px] font-bold bg-[#EFF3EB] text-[#4A5B38] px-2 py-0.5 rounded-full border border-[#4A5B38]/20">
                          V{item.currentVersion || 1}
                        </span>
                      </div>

                      <span
                        className={`text-[10px] font-extrabold px-2.5 py-1 rounded-full border uppercase tracking-wider shrink-0 ${
                          STATUS_BADGE_MAP[status] || STATUS_BADGE_MAP["NOT STARTED"]
                        }`}
                      >
                        {status}
                      </span>
                    </div>

                    <h2 className="text-base font-bold text-[#1F1F1F] truncate">
                      {item.factoryName || item.buyerBrand || `PO: ${item.poNumber || "Unassigned"}`}
                    </h2>
                    <p className="text-xs text-[#5C5650] truncate mb-4">
                      {item.poNumber ? `PO #${item.poNumber}` : "PO pending"} •{" "}
                      {item.productDescription || "Garment Quality Inspection"}
                    </p>

                    <div className="space-y-1.5 text-xs text-[#4A4540] mb-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-[#5C5650] shrink-0">
                          <User className="w-3.5 h-3.5 text-[#C8452A]" /> Created By:
                        </span>
                        <span className="flex items-center gap-1.5 min-w-0 justify-end">
                          <span className="font-semibold text-[#1F1F1F] truncate">
                            {item.createdByName || "Legacy Record"}
                          </span>
                          {item.createdByRole && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#F3E6D3] text-[#8E321D] border border-[#E8DAC8] shrink-0">
                              {formatRoleTitle(item.createdByRole)}
                            </span>
                          )}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-[#5C5650] shrink-0">
                          <UserCheck className="w-3.5 h-3.5 text-[#C8452A]" /> Inspector:
                        </span>
                        <span className="font-semibold text-[#1F1F1F] truncate">
                          {item.assignedInspectorName || item.inspectorName || "Unassigned"}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-[#5C5650]">
                          <Calendar className="w-3.5 h-3.5 text-[#C8452A]" /> Started On:
                        </span>
                        <span className="text-right">
                          {item.startedAt ? formatDateTime(item.startedAt) : "Not started yet"}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-[#5C5650]">
                          <Clock className="w-3.5 h-3.5 text-[#C8452A]" /> Last Updated:
                        </span>
                        <span className="text-right">{formatDateTime(item.updatedAt)}</span>
                      </div>

                      {item.enquiryId && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#5C5650]">Source:</span>
                          <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                            From Inspection Enquiry
                          </span>
                        </div>
                      )}
                    </div>

                    {status === "ON HOLD" && item.holdReason && (
                      <div className="mb-4 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
                        <strong>Hold Note:</strong> {item.holdReason}
                      </div>
                    )}
                  </div>

                  {/* Card Actions */}
                  <div className="pt-4 border-t border-[#E8DAC8]/60 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {status === "NOT STARTED" && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleStatusAction(item.id, "start", { navigateAfter: true })
                            }
                            className="flex-1 min-w-[120px] py-2 px-3 rounded-full bg-[#C8452A] hover:bg-[#B03820] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>Start Inspection</span>
                          </button>
                          <Link
                            href={`/inspections/${item.id}`}
                            className="py-2 px-3 rounded-full bg-[#F3E6D3] hover:bg-[#EBDBC4] text-[#1F1F1F] text-xs font-bold"
                          >
                            Brief
                          </Link>
                        </>
                      )}

                      {status === "IN PROGRESS" && (
                        <>
                          <Link
                            href={`/inspections/${item.id}`}
                            className="flex-1 min-w-[110px] py-2 px-3 rounded-full bg-[#1F1F1F] hover:bg-[#C8452A] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <FileEdit className="w-3.5 h-3.5" />
                            <span>Continue</span>
                          </Link>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setHoldTarget(item);
                              setHoldReason(item.holdReason || "");
                            }}
                            className="py-2 px-3 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-950 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <PauseCircle className="w-3.5 h-3.5" />
                            <span>Put On Hold</span>
                          </button>
                        </>
                      )}

                      {status === "ON HOLD" && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleStatusAction(item.id, "resume", { navigateAfter: true })
                            }
                            className="flex-1 min-w-[120px] py-2 px-3 rounded-full bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Resume Inspection</span>
                          </button>
                          <Link
                            href={`/inspections/${item.id}/preview`}
                            className="py-2 px-3 rounded-full bg-[#F3E6D3] text-[#1F1F1F] text-xs font-bold"
                          >
                            Preview
                          </Link>
                        </>
                      )}

                      {status === "COMPLETED" && (
                        <>
                          <Link
                            href={`/inspections/${item.id}/preview`}
                            className="flex-1 min-w-[110px] py-2 px-3 rounded-full bg-[#4A5B38] hover:bg-[#3d4b2e] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                          >
                            <Lock className="w-3.5 h-3.5" />
                            <span>View Report</span>
                          </Link>
                          {isAdmin && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setReopenTarget(item);
                                setReopenReason("");
                              }}
                              className="py-2 px-3 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-950 text-xs font-bold cursor-pointer"
                            >
                              Reopen
                            </button>
                          )}
                        </>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedHistoryItem(item)}
                          className="px-3 py-1 bg-[#FBF3E8] hover:bg-[#F3E6D3] border border-[#E8DAC8] text-[#1F1F1F] rounded-full text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <History className="w-3 h-3 text-[#C8452A]" />
                          <span>Activity &amp; History</span>
                        </button>

                        {status !== "NOT STARTED" && status !== "COMPLETED" && (
                          <Link
                            href={`/inspections/${item.id}/preview`}
                            className="px-3 py-1 bg-[#F7ECE9] text-[#C8452A] border border-[#C8452A]/30 rounded-full text-[11px] font-bold hover:bg-[#C8452A] hover:text-white transition-colors"
                          >
                            Preview
                          </Link>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        {item.excelFilePath && (
                          <a
                            href={`/api/inspections/${item.id}/download`}
                            download
                            className="p-1.5 bg-[#4A5B38] text-white rounded-full hover:bg-[#3d4b2e]"
                            title="Download Excel Report"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>
                        )}
                        {(status !== "COMPLETED" || isAdmin) && (
                          <button
                            type="button"
                            onClick={() => handleDelete(item.id)}
                            className="p-1.5 text-[#5C5650] hover:text-red-600 rounded-full hover:bg-red-50 cursor-pointer"
                            title="Delete Record"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create New Inspection Modal (always starts NOT STARTED) */}
      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent className="sm:max-w-lg bg-white p-6 sm:p-7 rounded-[28px] shadow-2xl border border-[#E8DAC8]">
          <DialogHeader>
            <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-[#C8452A] mb-1">
              <FileSpreadsheet className="w-4 h-4 text-[#C8452A]" />
              <span>Create Inspection (Initial Status: NOT STARTED)</span>
            </div>
            <DialogTitle className="text-xl font-extrabold text-[#1F1F1F]">
              New QA Inspection Record
            </DialogTitle>
            <DialogDescription className="text-xs text-[#4A4540]">
              This creates the inspection ID under <strong>Not Started</strong>. It remains Not Started until the Inspector opens it and clicks <strong>Start Inspection</strong>.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateNotStarted} className="mt-4 space-y-3.5">
            {createError && (
              <p className="text-xs text-red-600 font-semibold flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>{createError}</span>
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#1F1F1F] mb-1">
                  Inspection ID <span className="text-[#C8452A]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={createForm.inspectionNumber}
                  onChange={(e) =>
                    setCreateForm((p) => ({ ...p, inspectionNumber: e.target.value }))
                  }
                  placeholder="FI_MPSS_0010"
                  className="w-full text-sm px-3.5 py-2.5 bg-[#FBF3E8]/60 border border-[#E8DAC8] rounded-xl font-bold text-[#1F1F1F]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1F1F1F] mb-1">
                  PO Number
                </label>
                <input
                  type="text"
                  value={createForm.poNumber}
                  onChange={(e) =>
                    setCreateForm((p) => ({ ...p, poNumber: e.target.value }))
                  }
                  placeholder="e.g. PO-2026-101"
                  className="w-full text-sm px-3.5 py-2.5 bg-[#FBF3E8]/60 border border-[#E8DAC8] rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1F1F1F] mb-1">
                  Factory Name
                </label>
                <input
                  type="text"
                  value={createForm.factoryName}
                  onChange={(e) =>
                    setCreateForm((p) => ({ ...p, factoryName: e.target.value }))
                  }
                  placeholder="Factory / Supplier unit"
                  className="w-full text-sm px-3.5 py-2.5 bg-[#FBF3E8]/60 border border-[#E8DAC8] rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1F1F1F] mb-1">
                  Buyer / Company
                </label>
                <input
                  type="text"
                  value={createForm.buyerBrand}
                  onChange={(e) =>
                    setCreateForm((p) => ({ ...p, buyerBrand: e.target.value }))
                  }
                  placeholder="Brand or Company"
                  className="w-full text-sm px-3.5 py-2.5 bg-[#FBF3E8]/60 border border-[#E8DAC8] rounded-xl"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1F1F1F] mb-1">
                Product Description
              </label>
              <input
                type="text"
                value={createForm.productDescription}
                onChange={(e) =>
                  setCreateForm((p) => ({ ...p, productDescription: e.target.value }))
                }
                placeholder="e.g. Men's Combed Cotton Polo Shirts"
                className="w-full text-sm px-3.5 py-2.5 bg-[#FBF3E8]/60 border border-[#E8DAC8] rounded-xl"
              />
            </div>

            {isAdmin && (
              <div>
                <label className="block text-xs font-bold text-[#1F1F1F] mb-1">
                  Assign to QA Inspector
                </label>
                <select
                  value={createForm.assignedInspectorId}
                  onChange={(e) =>
                    setCreateForm((p) => ({
                      ...p,
                      assignedInspectorId: e.target.value,
                    }))
                  }
                  className="w-full text-sm px-3.5 py-2.5 bg-[#FBF3E8]/60 border border-[#E8DAC8] rounded-xl font-semibold"
                >
                  <option value="">Unassigned (Admin pool)</option>
                  {inspectors.map((ins) => (
                    <option key={ins.id} value={ins.id}>
                      {ins.name} ({ins.email})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <DialogFooter className="mt-5 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateDialogOpen(false)}
                className="rounded-full px-5 text-xs font-bold cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={creating}
                className="btn-pill-primary rounded-full px-6 text-xs font-bold cursor-pointer"
              >
                {creating ? "Creating..." : "Create (Not Started)"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Put On Hold Modal */}
      <Dialog
        open={Boolean(holdTarget)}
        onOpenChange={(open) => !open && setHoldTarget(null)}
      >
        <DialogContent className="sm:max-w-md bg-white p-6 rounded-[24px] border border-[#E8DAC8]">
          <DialogHeader>
            <DialogTitle className="text-lg font-extrabold text-[#1F1F1F]">
              Put Inspection On Hold
            </DialogTitle>
            <DialogDescription className="text-xs text-[#4A4540]">
              Mark <strong>{holdTarget?.inspectionNumber}</strong> as <strong>ON HOLD</strong>. You can resume it back to In Progress later without losing any timestamps or data.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 mt-2">
            <label className="block text-xs font-bold text-[#1F1F1F]">
              Hold Reason / Note (Optional)
            </label>
            <textarea
              rows={3}
              value={holdReason}
              onChange={(e) => setHoldReason(e.target.value)}
              placeholder="e.g. Waiting for factory carton re-packing / trim approval..."
              className="w-full rounded-xl border border-[#E8DAC8] p-3 text-sm bg-[#FBF3E8]/40"
            />
          </div>
          <DialogFooter className="mt-4 flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setHoldTarget(null)}
              className="rounded-full text-xs font-bold cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={async () => {
                const t = holdTarget;
                setHoldTarget(null);
                if (t) {
                  await handleStatusAction(t.id, "hold", { reason: holdReason });
                }
              }}
              className="rounded-full bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
            >
              Confirm On Hold
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Controlled Admin Reopen Modal */}
      <Dialog
        open={Boolean(reopenTarget)}
        onOpenChange={(open) => !open && setReopenTarget(null)}
      >
        <DialogContent className="sm:max-w-md bg-white p-6 rounded-[24px] border border-[#E8DAC8]">
          <DialogHeader>
            <DialogTitle className="text-lg font-extrabold text-[#1F1F1F]">
              Reopen Completed Inspection
            </DialogTitle>
            <DialogDescription className="text-xs text-[#4A4540]">
              Admin-only controlled action. Creates an archived snapshot of{" "}
              <strong>{reopenTarget?.inspectionNumber}</strong> V
              {reopenTarget?.currentVersion || 1} and reopens it as <strong>IN PROGRESS</strong>.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleReopenSubmit} className="space-y-4 mt-2">
            <div>
              <label className="block text-xs font-bold text-[#1F1F1F] mb-1">
                Mandatory Audit Reason <span className="text-[#C8452A]">*</span>
              </label>
              <textarea
                required
                rows={3}
                value={reopenReason}
                onChange={(e) => setReopenReason(e.target.value)}
                placeholder="Explain why this completed report is being reopened..."
                className="w-full rounded-xl border border-[#E8DAC8] p-3 text-sm bg-[#FBF3E8]/40"
              />
            </div>
            <DialogFooter className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setReopenTarget(null)}
                className="rounded-full text-xs font-bold cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="rounded-full bg-[#C8452A] hover:bg-[#B03820] text-white text-xs font-bold cursor-pointer"
              >
                Confirm &amp; Reopen
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Activity & Version History Modal */}
      {selectedHistoryItem && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E8DAC8] rounded-[28px] max-w-xl w-full p-6 sm:p-7 space-y-4 shadow-xl max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E8DAC8] pb-3">
              <div>
                <h3 className="text-base font-extrabold text-[#1F1F1F]">
                  Lifecycle &amp; Audit Trail: {selectedHistoryItem.inspectionNumber}
                </h3>
                <p className="text-xs text-[#5C5650]">
                  Current Status: <strong>{selectedHistoryItem.status}</strong> • Version V
                  {selectedHistoryItem.currentVersion || 1}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedHistoryItem(null)}
                className="px-3 py-1 text-xs font-bold bg-[#F3E6D3] text-[#1F1F1F] rounded-full hover:bg-[#EBDBC4] cursor-pointer"
              >
                Close
              </button>
            </div>

            {/* Key Workflow Timestamps */}
            <div className="grid grid-cols-2 gap-2.5 text-xs bg-[#FBF3E8]/70 p-4 rounded-2xl border border-[#E8DAC8]">
              <div>
                <span className="text-[#5C5650] block">Created By</span>
                <strong>
                  {selectedHistoryItem.createdByName || "Legacy Record"}
                  {selectedHistoryItem.createdByRole
                    ? ` (${formatRoleTitle(selectedHistoryItem.createdByRole)})`
                    : ""}
                </strong>
              </div>
              <div>
                <span className="text-[#5C5650] block">Assigned Inspector</span>
                <strong>
                  {selectedHistoryItem.assignedInspectorName ||
                    selectedHistoryItem.inspectorName ||
                    "Unassigned"}
                </strong>
              </div>
              <div>
                <span className="text-[#5C5650] block">Created Date</span>
                <strong>{formatDateTime(selectedHistoryItem.createdAt)}</strong>
              </div>
              <div>
                <span className="text-[#5C5650] block">Started Date</span>
                <strong>{formatDateTime(selectedHistoryItem.startedAt)}</strong>
              </div>
              <div>
                <span className="text-[#5C5650] block">On Hold Date</span>
                <strong>{formatDateTime(selectedHistoryItem.onHoldAt)}</strong>
              </div>
              <div>
                <span className="text-[#5C5650] block">Resumed Date</span>
                <strong>{formatDateTime(selectedHistoryItem.resumedAt)}</strong>
              </div>
              <div>
                <span className="text-[#5C5650] block">Completion Date</span>
                <strong>{formatDateTime(selectedHistoryItem.completedAt)}</strong>
              </div>
              <div>
                <span className="text-[#5C5650] block">Last Updated</span>
                <strong>{formatDateTime(selectedHistoryItem.updatedAt)}</strong>
              </div>
            </div>

            {/* Status Change & Activity Audit Trail */}
            <div className="space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#5C5650]">
                Audit Trail
              </p>
              {selectedHistoryItem.auditLogs?.length > 0 ? (
                selectedHistoryItem.auditLogs.map((log: any, idx: number) => (
                  <div
                    key={log.id || idx}
                    className="p-3 rounded-xl border border-[#E8DAC8] bg-white text-xs space-y-0.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-[#C8452A]">{log.action}</span>
                      <span className="text-[11px] text-[#5C5650]">
                        {formatDateTime(log.timestamp)}
                      </span>
                    </div>
                    <p className="text-[#1F1F1F]">{log.details}</p>
                    <p className="text-[11px] text-[#5C5650]">
                      By: {log.performedByName}
                    </p>
                  </div>
                ))
              ) : (
                <p className="text-xs text-[#5C5650] py-2">No status activity logged yet.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
