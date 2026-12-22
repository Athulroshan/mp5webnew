"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  Calendar,
  CheckCircle,
  Clock,
  ExternalLink,
  History,
  Layers,
  PauseCircle,
  Play,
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
  DialogFooter,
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
import { INSPECTION_STATUSES } from "@/lib/inspection-workflow";
import { formatRoleTitle } from "@/lib/roles";

const STATUS_BADGE: Record<string, string> = {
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

export default function InspectionMonitoringDashboard({
  adminEmail,
  userRole,
}: {
  adminEmail: string;
  userRole: string;
}) {
  const router = useRouter();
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

  const [inspectorFilter, setInspectorFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  const [historyTarget, setHistoryTarget] = useState<any | null>(null);
  const [assignTarget, setAssignTarget] = useState<any | null>(null);
  const [assignInspectorId, setAssignInspectorId] = useState("");
  const [reopenTarget, setReopenTarget] = useState<any | null>(null);
  const [reopenReason, setReopenReason] = useState("");
  const [actionBusy, setActionBusy] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchQuery), 250);
    return () => clearTimeout(t);
  }, [searchQuery]);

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

  const fetchMonitoring = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const params = new URLSearchParams();
        if (inspectorFilter !== "all") params.set("inspectorId", inspectorFilter);
        if (statusFilter !== "all") params.set("status", statusFilter);
        if (dateFrom) params.set("dateFrom", dateFrom);
        if (dateTo) params.set("dateTo", dateTo);
        if (debouncedSearch.trim()) params.set("q", debouncedSearch.trim());

        const res = await fetch(`/api/admin/monitoring?${params.toString()}`, {
          headers: getAuthHeaders(),
          credentials: "include",
          cache: "no-store",
        });
        if (res.status === 401 || res.status === 403) {
          router.push("/admin/login?redirect=/admin/monitoring");
          return;
        }
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.message || "Failed to load inspection monitoring");
        }
        setInspections(json.inspections || []);
        setInspectors(json.inspectors || []);
        if (json.summary) setSummary(json.summary);
        setLastSyncedAt(
          new Date(json.serverTime || Date.now()).toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })
        );
        setError(null);
      } catch (err: any) {
        if (!silent) setError(err?.message || "Failed to load inspection monitoring");
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [inspectorFilter, statusFilter, dateFrom, dateTo, debouncedSearch, router]
  );

  useEffect(() => {
    fetchMonitoring(false);
  }, [fetchMonitoring]);

  // Real-time synchronization (every 5s while tab visible + immediate refresh on focus)
  useEffect(() => {
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchMonitoring(true);
      }
    }, 5000);
    const onFocus = () => fetchMonitoring(true);
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [fetchMonitoring]);

  const handleAssignSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTarget || !assignInspectorId) return;
    setActionBusy(true);
    try {
      const res = await fetch(`/api/inspections/${assignTarget.id}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        credentials: "include",
        cache: "no-store",
        body: JSON.stringify({
          action: "assign",
          assignedInspectorId: assignInspectorId,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Could not assign inspector");
      }
      setAssignTarget(null);
      await fetchMonitoring(false);
    } catch (err: any) {
      setError(err?.message || "Assignment failed");
    } finally {
      setActionBusy(false);
    }
  };

  const handleReopenSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reopenTarget || !reopenReason.trim()) return;
    setActionBusy(true);
    try {
      const res = await fetch(`/api/inspections/${reopenTarget.id}/reopen`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        credentials: "include",
        cache: "no-store",
        body: JSON.stringify({ changeReason: reopenReason.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Could not reopen inspection");
      }
      setReopenTarget(null);
      setReopenReason("");
      await fetchMonitoring(false);
    } catch (err: any) {
      setError(err?.message || "Reopen failed");
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF6F0] flex flex-col pt-28 sm:pt-24">
      <AdminNavbar
        activeSection="monitoring"
        adminEmail={adminEmail}
        userRole={userRole}
        onRefresh={() => fetchMonitoring(false)}
        onLogout={handleLogout}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        {/* Header */}
        <div className="bg-white border border-[#E6D6BD] rounded-2xl p-5 sm:p-6 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
                <Activity className="w-4 h-4" /> LIVE INSPECTION OPERATIONS
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-800">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                Live Sync {lastSyncedAt ? `• ${lastSyncedAt}` : ""}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1F1F1F] mt-1">
              Inspection Monitoring Dashboard
            </h1>
            <p className="text-sm text-[#5C5650] mt-1">
              Monitor what each QA Inspector is working on in real time — synchronized directly with all QA Dashboard records.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link href="/inspections">
              <Button variant="outline" className="h-10 text-xs font-bold cursor-pointer">
                Open QA Dashboard
              </Button>
            </Link>
            <Link href="/admin/inspection-enquiries">
              <Button className="h-10 bg-[#C8452A] hover:bg-[#B03820] text-white text-xs font-bold cursor-pointer">
                Inspection Enquiries
              </Button>
            </Link>
          </div>
        </div>

        {/* 5 Real Database Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#E6D6BD] shadow-2xs flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-[#F7ECE9] text-[#C8452A]">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#5C5650]">Total Inspections</p>
              <p className="text-2xl font-black text-[#1F1F1F]">{summary.total}</p>
            </div>
          </div>

          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#E6D6BD] shadow-2xs flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-slate-100 text-slate-700">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#5C5650]">Not Started</p>
              <p className="text-2xl font-black text-slate-900">{summary.notStarted}</p>
            </div>
          </div>

          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#E6D6BD] shadow-2xs flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-sky-100 text-sky-700">
              <Play className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#5C5650]">In Progress</p>
              <p className="text-2xl font-black text-sky-900">{summary.inProgress}</p>
            </div>
          </div>

          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#E6D6BD] shadow-2xs flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-100 text-amber-800">
              <PauseCircle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#5C5650]">On Hold</p>
              <p className="text-2xl font-black text-amber-900">{summary.onHold}</p>
            </div>
          </div>

          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#E6D6BD] shadow-2xs flex items-center gap-3 col-span-2 sm:col-span-1">
            <div className="p-2.5 rounded-xl bg-emerald-100 text-emerald-700">
              <CheckCircle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#5C5650]">Completed</p>
              <p className="text-2xl font-black text-emerald-900">{summary.completed}</p>
            </div>
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 font-semibold">
            {error}
          </div>
        )}

        {/* Monitoring Filters & Table */}
        <Card className="border-[#E6D6BD] shadow-xs">
          <CardHeader className="space-y-4 border-b border-slate-100">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-lg font-extrabold">
                  Live Inspector Activity ({inspections.length})
                </CardTitle>
                <CardDescription>
                  Filter by Inspector, workflow status, date range, or Inspection ID.
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => fetchMonitoring(false)}
                className="h-9 px-3.5 text-xs font-bold cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
                Sync Now
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
              <div className="lg:col-span-3 relative">
                <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                <Input
                  placeholder="Inspection ID, PO, factory..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 h-10 text-sm"
                />
              </div>

              <div className="lg:col-span-3">
                <select
                  aria-label="Filter by Inspector"
                  value={inspectorFilter}
                  onChange={(e) => setInspectorFilter(e.target.value)}
                  className="w-full h-10 px-3 rounded-md border border-slate-200 bg-white text-sm font-semibold"
                >
                  <option value="all">All Inspectors</option>
                  {inspectors.map((ins) => (
                    <option key={ins.id} value={ins.id}>
                      {ins.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-2">
                <select
                  aria-label="Filter by Status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full h-10 px-3 rounded-md border border-slate-200 bg-white text-sm font-semibold"
                >
                  <option value="all">All Statuses</option>
                  {INSPECTION_STATUSES.map((st) => (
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
                  className="pl-9 h-10 text-xs sm:text-sm"
                />
              </div>

              <div className="lg:col-span-2 relative flex items-center">
                <Calendar className="w-4 h-4 absolute left-3 text-slate-400 pointer-events-none" />
                <Input
                  type="date"
                  aria-label="To Date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="pl-9 h-10 text-xs sm:text-sm"
                />
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50 text-xs sm:text-sm">
                  <TableHead className="font-bold">Inspection ID</TableHead>
                  <TableHead className="font-bold">Inspector</TableHead>
                  <TableHead className="font-bold">Factory / Company</TableHead>
                  <TableHead className="font-bold">Started On</TableHead>
                  <TableHead className="font-bold">Last Updated</TableHead>
                  <TableHead className="font-bold">Status</TableHead>
                  <TableHead className="text-right font-bold">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {inspections.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-12 text-sm text-slate-500">
                      {loading
                        ? "Loading inspection activity..."
                        : "No inspections match your selected filters."}
                    </TableCell>
                  </TableRow>
                ) : (
                  inspections.map((item) => (
                    <TableRow key={item.id} className="hover:bg-slate-50/70">
                      <TableCell className="py-3.5 whitespace-nowrap">
                        <div className="font-mono text-sm font-extrabold text-[#C8452A]">
                          {item.inspectionNumber}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          V{item.currentVersion || 1}
                          {item.poNumber ? ` • PO: ${item.poNumber}` : ""}
                        </div>
                      </TableCell>

                      <TableCell className="py-3.5">
                        <div className="font-semibold text-sm text-slate-900">
                          {item.assignedInspectorName ||
                            item.inspectorName ||
                            item.startedByName ||
                            "Unassigned"}
                        </div>
                        {item.createdByName && (
                          <div className="text-[11px] text-slate-500">
                            Created by: {item.createdByName}
                            {item.createdByRole
                              ? ` (${formatRoleTitle(item.createdByRole)})`
                              : ""}
                          </div>
                        )}
                      </TableCell>

                      <TableCell className="py-3.5">
                        <div className="font-semibold text-sm text-slate-900">
                          {item.factoryName || "—"}
                        </div>
                        <div className="text-xs text-slate-500">
                          {item.buyerBrand || item.productDescription || ""}
                        </div>
                      </TableCell>

                      <TableCell className="py-3.5 whitespace-nowrap text-xs sm:text-sm text-slate-700">
                        {item.startedAt ? formatDateTime(item.startedAt) : "Not started"}
                      </TableCell>

                      <TableCell className="py-3.5 whitespace-nowrap text-xs sm:text-sm text-slate-700">
                        {formatDateTime(item.updatedAt)}
                      </TableCell>

                      <TableCell className="py-3.5">
                        <span
                          className={`inline-block px-2.5 py-1 rounded-full border text-[11px] font-extrabold uppercase tracking-wider whitespace-nowrap ${
                            STATUS_BADGE[item.status] || STATUS_BADGE["NOT STARTED"]
                          }`}
                        >
                          {item.status}
                        </span>
                        {item.status === "ON HOLD" && item.holdReason && (
                          <div className="text-[11px] text-amber-800 mt-1 max-w-[180px] truncate">
                            {item.holdReason}
                          </div>
                        )}
                      </TableCell>

                      <TableCell className="py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setHistoryTarget(item)}
                            className="h-8 px-2.5 text-xs font-semibold cursor-pointer"
                            title="Activity & Audit Trail"
                          >
                            <History className="w-3.5 h-3.5" />
                          </Button>

                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setAssignTarget(item);
                              setAssignInspectorId(item.assignedInspectorId || "");
                            }}
                            className="h-8 px-2.5 text-xs font-semibold cursor-pointer"
                            title="Assign Inspector"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                          </Button>

                          {item.status === "COMPLETED" && (
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => {
                                setReopenTarget(item);
                                setReopenReason("");
                              }}
                              className="h-8 px-2.5 bg-amber-100 hover:bg-amber-200 text-amber-950 text-xs font-bold cursor-pointer"
                            >
                              Reopen
                            </Button>
                          )}

                          <Link
                            href={`/inspections/${item.id}/preview`}
                            className="h-8 px-3 rounded-lg bg-[#C8452A] hover:bg-[#B03820] text-white text-xs font-bold inline-flex items-center gap-1"
                          >
                            <span>View</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </main>

      {/* Assign Inspector Modal */}
      <Dialog
        open={Boolean(assignTarget)}
        onOpenChange={(open) => !open && setAssignTarget(null)}
      >
        <DialogContent className="sm:max-w-md bg-white p-6 rounded-2xl border border-[#E6D6BD]">
          <DialogHeader>
            <DialogTitle className="text-lg font-extrabold">
              Assign QA Inspector — {assignTarget?.inspectionNumber}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600">
              Select which registered Inspector owns this inspection.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAssignSave} className="space-y-4 mt-2">
            <select
              required
              aria-label="Select Inspector"
              value={assignInspectorId}
              onChange={(e) => setAssignInspectorId(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm font-semibold"
            >
              <option value="">Choose QA Inspector...</option>
              {inspectors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.name} ({ins.email})
                </option>
              ))}
            </select>
            <DialogFooter className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setAssignTarget(null)}
                className="text-xs font-bold cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={actionBusy}
                className="bg-[#C8452A] hover:bg-[#B03820] text-white text-xs font-bold cursor-pointer"
              >
                {actionBusy ? "Saving..." : "Save Assignment"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Admin Reopen Modal */}
      <Dialog
        open={Boolean(reopenTarget)}
        onOpenChange={(open) => !open && setReopenTarget(null)}
      >
        <DialogContent className="sm:max-w-md bg-white p-6 rounded-2xl border border-[#E6D6BD]">
          <DialogHeader>
            <DialogTitle className="text-lg font-extrabold">
              Reopen Completed Inspection
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600">
              Archives current completed snapshot and moves{" "}
              <strong>{reopenTarget?.inspectionNumber}</strong> to{" "}
              <strong>IN PROGRESS</strong>.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleReopenSave} className="space-y-4 mt-2">
            <textarea
              required
              rows={3}
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              placeholder="Mandatory audit reason for reopening..."
              className="w-full p-3 rounded-xl border border-slate-300 text-sm"
            />
            <DialogFooter className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setReopenTarget(null)}
                className="text-xs font-bold cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={actionBusy}
                className="bg-[#C8452A] hover:bg-[#B03820] text-white text-xs font-bold cursor-pointer"
              >
                {actionBusy ? "Reopening..." : "Confirm Reopen"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Activity & Timestamps Modal */}
      {historyTarget && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E6D6BD] rounded-2xl max-w-xl w-full p-6 space-y-4 shadow-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-[#1F1F1F]">
                  Inspection Lifecycle — {historyTarget.inspectionNumber}
                </h3>
                <p className="text-xs text-slate-600">
                  Status: <strong>{historyTarget.status}</strong> • Version V
                  {historyTarget.currentVersion || 1}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryTarget(null)}
                className="px-3 py-1 rounded-full bg-slate-100 text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs bg-[#FAF6F0] p-4 rounded-xl border border-[#E6D6BD]">
              <div>
                <span className="text-slate-500 block">Created Date</span>
                <strong>{formatDateTime(historyTarget.createdAt)}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Created By</span>
                <strong>{historyTarget.createdByName || "—"}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Assigned Inspector</span>
                <strong>{historyTarget.assignedInspectorName || "Unassigned"}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Started Date</span>
                <strong>{formatDateTime(historyTarget.startedAt)}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">On Hold Date</span>
                <strong>{formatDateTime(historyTarget.onHoldAt)}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Resumed Date</span>
                <strong>{formatDateTime(historyTarget.resumedAt)}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Completion Date</span>
                <strong>{formatDateTime(historyTarget.completedAt)}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Last Updated</span>
                <strong>{formatDateTime(historyTarget.updatedAt)}</strong>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Status Change Audit Trail
              </p>
              {historyTarget.auditLogs?.length > 0 ? (
                historyTarget.auditLogs.map((log: any, idx: number) => (
                  <div
                    key={log.id || idx}
                    className="p-3 rounded-xl border border-slate-200 text-xs space-y-0.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-[#C8452A]">{log.action}</span>
                      <span className="text-slate-500">{formatDateTime(log.timestamp)}</span>
                    </div>
                    <p className="text-slate-800">{log.details}</p>
                    <p className="text-[11px] text-slate-500">
                      Actor: {log.performedByName}
                    </p>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-500">No status transitions logged yet.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
