"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserPlus,
  UserX,
  Users,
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
import { formatRoleBadgeLabel } from "@/lib/roles";

interface StaffUser {
  id: string;
  name: string;
  email: string;
  role: string;
  roleLabel: string;
  isActive: boolean;
  emailVerified: boolean;
  mustChangePassword?: boolean;
  hasActiveHandover?: boolean;
  tempHandoverExpiresAt?: string | null;
  supabaseUid?: string | null;
  isProtectedSuperAdmin: boolean;
  roleUpdatedBy?: string | null;
  roleUpdatedAt?: string | null;
  lastLogin?: string | null;
  createdAt: string;
}

interface AuditEntry {
  id: string;
  targetUserId: string;
  targetEmail: string;
  action: string;
  previousRole: string;
  newRole: string;
  changedByEmail: string;
  details: string;
  createdAt: string;
}

const ROLE_BADGE_STYLES: Record<string, string> = {
  superadmin: "bg-amber-100 text-amber-950 border-amber-300",
  admin: "bg-[#C8452A]/10 text-[#C8452A] border-[#C8452A]/30",
  inspector: "bg-sky-100 text-sky-900 border-sky-300",
};

function formatDateTime(value?: string | null, withTime = true): string {
  if (!value) return "Never";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      dateStyle: "medium",
      ...(withTime ? { timeStyle: "short" } : {}),
      timeZone: "Asia/Kolkata",
    }).format(new Date(value));
  } catch {
    return String(value);
  }
}

function generateSecureTempPassword(length = 14): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const symbols = "!@#$%&*?";
  const all = upper + lower + digits + symbols;

  const pick = (pool: string) => {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    return pool[arr[0] % pool.length];
  };

  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  while (chars.length < length) {
    chars.push(pick(all));
  }
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    const j = arr[0] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

export default function UsersManager({
  adminEmail,
  userRole,
}: {
  adminEmail: string;
  userRole: string;
}) {
  const router = useRouter();
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [stats, setStats] = useState({
    totalUsers: 0,
    activeAdmins: 0,
    activeInspectors: 0,
    deactivatedAccounts: 0,
  });

  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [pageNotice, setPageNotice] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchQuery), 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  // Add User Modal state
  const [addOpen, setAddOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createForm, setCreateForm] = useState({
    name: "",
    email: "",
    role: "inspector" as "admin" | "inspector",
  });
  const [createResult, setCreateResult] = useState<{
    user: StaffUser;
    message: string;
    emailSent: boolean;
    setupLink?: string | null;
    warning?: string | null;
  } | null>(null);

  // View Details Modal
  const [detailUser, setDetailUser] = useState<StaffUser | null>(null);

  // Role Change Confirmation Modal
  const [roleConfirmTarget, setRoleConfirmTarget] = useState<{
    user: StaffUser;
    nextRole: "admin" | "inspector";
  } | null>(null);

  // Activate/Deactivate Confirmation Modal
  const [statusConfirmTarget, setStatusConfirmTarget] = useState<{
    user: StaffUser;
    nextActive: boolean;
  } | null>(null);

  const [confirmBusy, setConfirmBusy] = useState(false);

  // Dedicated Password Management Modal (A: Reset Temp Password, B: View Handover, C: Reset Link)
  const [resetTarget, setResetTarget] = useState<StaffUser | null>(null);
  const [resetTab, setResetTab] = useState<"reset" | "handover" | "link">("reset");
  const [resetBusy, setResetBusy] = useState(false);
  const [resetFeedback, setResetFeedback] = useState<{
    type: "success" | "error";
    message: string;
    setupLink?: string | null;
  } | null>(null);
  const [tempPassword, setTempPassword] = useState("");
  const [generatedOncePassword, setGeneratedOncePassword] = useState<string | null>(null);
  const [showTempPassword, setShowTempPassword] = useState(false);
  const [requirePasswordChange, setRequirePasswordChange] = useState(true);
  const [revealedHandover, setRevealedHandover] = useState<{
    temporaryPassword: string;
    expiresAt: string;
  } | null>(null);
  const [showRevealedHandover, setShowRevealedHandover] = useState(false);
  const [copiedText, setCopiedText] = useState<"temp" | "handover" | "link" | "createLink" | null>(null);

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

  const handleCopy = async (
    text: string,
    which: "temp" | "handover" | "link" | "createLink"
  ) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedText(which);
      setTimeout(() => setCopiedText(null), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setPageError(null);
    try {
      const params = new URLSearchParams();
      if (debouncedSearch.trim()) params.set("q", debouncedSearch.trim());
      if (roleFilter !== "all") params.set("role", roleFilter);
      if (statusFilter !== "all") params.set("status", statusFilter);

      const res = await fetch(`/api/admin/users?${params.toString()}`, {
        headers: getAuthHeaders(),
        credentials: "include",
        cache: "no-store",
      });
      if (res.status === 401 || res.status === 403) {
        router.push("/admin");
        return;
      }
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Could not load user accounts.");
      }

      setUsers(json.users || []);
      setAuditLogs(json.auditLogs || []);
      if (json.stats) {
        setStats({
          totalUsers: Number(json.stats.totalUsers ?? 0),
          activeAdmins: Number(json.stats.activeAdmins ?? 0),
          activeInspectors: Number(json.stats.activeInspectors ?? 0),
          deactivatedAccounts: Number(json.stats.deactivatedAccounts ?? 0),
        });
      }
    } catch (err: any) {
      setPageError(err?.message || "Failed to load user accounts.");
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, roleFilter, statusFilter, router]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const openAddModal = () => {
    setCreateError(null);
    setCreateResult(null);
    setCreateForm({ name: "", email: "", role: "inspector" });
    setAddOpen(true);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setCreateError(null);

    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeaders(),
        },
        credentials: "include",
        body: JSON.stringify({
          name: createForm.name.trim(),
          email: createForm.email.trim(),
          role: createForm.role,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Could not create user account.");
      }

      setCreateResult({
        user: json.user,
        message: json.message,
        emailSent: Boolean(json.emailSent),
        setupLink: json.setupLink || null,
        warning: json.warning || null,
      });
      await fetchUsers();
    } catch (err: any) {
      setCreateError(err?.message || "Error creating user account.");
    } finally {
      setCreating(false);
    }
  };

  const executeConfirmUpdate = async () => {
    const target = roleConfirmTarget?.user || statusConfirmTarget?.user;
    if (!target) return;

    const payload: Record<string, any> = {};
    if (roleConfirmTarget) payload.role = roleConfirmTarget.nextRole;
    if (statusConfirmTarget) payload.isActive = statusConfirmTarget.nextActive;

    setConfirmBusy(true);
    setPageError(null);
    setPageNotice(null);

    try {
      const res = await fetch(`/api/admin/users/${target.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeaders(),
        },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Could not update user account.");
      }

      setPageNotice(json.message || "User account updated.");
      setRoleConfirmTarget(null);
      setStatusConfirmTarget(null);
      await fetchUsers();
      if (detailUser?.id === target.id && json.user) {
        setDetailUser(json.user);
      }
    } catch (err: any) {
      setPageError(err?.message || "Action failed.");
      setRoleConfirmTarget(null);
      setStatusConfirmTarget(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  const openResetModal = (u: StaffUser) => {
    setResetTarget(u);
    setResetTab("reset");
    setResetFeedback(null);
    setTempPassword(generateSecureTempPassword());
    setGeneratedOncePassword(null);
    setShowTempPassword(true);
    setRequirePasswordChange(true);
    setRevealedHandover(null);
    setShowRevealedHandover(false);
  };

  const closeResetModal = () => {
    setResetTarget(null);
    setTempPassword("");
    setGeneratedOncePassword(null);
    setRevealedHandover(null);
    setResetFeedback(null);
  };

  const handleSendResetLink = async () => {
    if (!resetTarget) return;
    setResetBusy(true);
    setResetFeedback(null);

    try {
      const res = await fetch(`/api/admin/users/${resetTarget.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeaders(),
        },
        credentials: "include",
        body: JSON.stringify({ action: "send_password_reset" }),
      });
      const json = await res.json().catch(() => ({}));

      if (!res.ok || !json.success) {
        setResetFeedback({
          type: "error",
          message:
            json.message ||
            "Could not send reset email via Supabase Auth. Try Option B to generate a temporary password.",
          setupLink: json.setupLink || null,
        });
      } else {
        setResetFeedback({
          type: "success",
          message:
            json.message ||
            `Password reset email sent to ${resetTarget.email}.`,
        });
      }
      await fetchUsers();
    } catch (err: any) {
      setResetFeedback({
        type: "error",
        message: err?.message || "Network error while sending reset link.",
      });
    } finally {
      setResetBusy(false);
    }
  };

  const handleSetTemporaryPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    if (tempPassword.trim().length < 8) {
      setResetFeedback({
        type: "error",
        message: "Temporary password must be at least 8 characters long.",
      });
      return;
    }

    setResetBusy(true);
    setResetFeedback(null);

    try {
      const res = await fetch(`/api/admin/users/${resetTarget.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeaders(),
        },
        credentials: "include",
        body: JSON.stringify({
          action: "set_temporary_password",
          temporaryPassword: tempPassword,
          requirePasswordChange,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Could not set temporary password.");
      }

      setResetFeedback({
        type: "success",
        message:
          json.message ||
          `Temporary password set for ${resetTarget.email}. Copy and share it securely with the user.`,
      });
      setGeneratedOncePassword(json.temporaryPassword || tempPassword);
      if (json.user) {
        setResetTarget(json.user);
      }
      await fetchUsers();
    } catch (err: any) {
      setResetFeedback({
        type: "error",
        message: err?.message || "Failed to set temporary password.",
      });
    } finally {
      setResetBusy(false);
    }
  };

  const handleRevealHandoverPassword = async () => {
    if (!resetTarget) return;
    setResetBusy(true);
    setResetFeedback(null);
    setRevealedHandover(null);

    try {
      const res = await fetch(`/api/admin/users/${resetTarget.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeaders(),
        },
        credentials: "include",
        body: JSON.stringify({ action: "reveal_temporary_password" }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success || !json.temporaryPassword) {
        throw new Error(json.message || "Temporary handover password is unavailable or expired.");
      }
      setRevealedHandover({
        temporaryPassword: json.temporaryPassword,
        expiresAt: json.expiresAt,
      });
      setShowRevealedHandover(false);
      await fetchUsers();
    } catch (err: any) {
      setResetFeedback({
        type: "error",
        message: err?.message || "Could not retrieve temporary handover password.",
      });
      await fetchUsers();
    } finally {
      setResetBusy(false);
    }
  };

  const renderUserActions = (u: StaffUser) => {
    if (u.isProtectedSuperAdmin) {
      return (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 text-xs font-bold">
            <Lock className="w-3.5 h-3.5" />
            Protected
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setDetailUser(u)}
            className="h-8 px-2.5 text-xs font-semibold border-[#DFCBB2] bg-white text-[#1F1F1F] hover:border-[#C8452A] cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5 mr-1" />
            View Details
          </Button>
        </div>
      );
    }

    return (
      <div className="flex flex-wrap items-center justify-end gap-1.5">
        <select
          aria-label={`Change role for ${u.email}`}
          value={u.role}
          onChange={(e) => {
            const nextRole = e.target.value as "admin" | "inspector";
            if (nextRole !== u.role) {
              setRoleConfirmTarget({ user: u, nextRole });
            }
          }}
          className="h-8 px-2.5 rounded-lg border border-[#DFCBB2] bg-white text-xs font-bold text-[#1F1F1F] hover:border-[#C8452A] focus:border-[#C8452A] focus:outline-none cursor-pointer"
        >
          <option value="admin">ADMIN</option>
          <option value="inspector">INSPECTOR</option>
        </select>

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setStatusConfirmTarget({ user: u, nextActive: !u.isActive })}
          className={`h-8 px-2.5 text-xs font-semibold bg-white cursor-pointer ${
            u.isActive
              ? "border-red-200 text-red-700 hover:bg-red-50"
              : "border-emerald-300 text-emerald-700 hover:bg-emerald-50"
          }`}
        >
          {u.isActive ? (
            <>
              <UserX className="w-3.5 h-3.5 mr-1" />
              Deactivate
            </>
          ) : (
            <>
              <UserCheck className="w-3.5 h-3.5 mr-1" />
              Activate
            </>
          )}
        </Button>

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => openResetModal(u)}
          className="h-8 px-2.5 text-xs font-semibold border-[#DFCBB2] bg-white text-[#1F1F1F] hover:border-[#C8452A] cursor-pointer"
        >
          <KeyRound className="w-3.5 h-3.5 mr-1 text-[#C8452A]" />
          Password Management
        </Button>

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setDetailUser(u)}
          className="h-8 px-2.5 text-xs font-semibold border-[#DFCBB2] bg-white text-[#4A4540] hover:border-[#1F1F1F] cursor-pointer"
        >
          <Eye className="w-3.5 h-3.5 mr-1" />
          Details
        </Button>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#FAF6F0] flex flex-col pt-24 sm:pt-20 overflow-x-hidden">
      <AdminNavbar
        activeSection="users"
        adminEmail={adminEmail}
        userRole={userRole}
        onRefresh={fetchUsers}
        onLogout={handleLogout}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        {/* Dashboard Header */}
        <section className="bg-white border border-[#E6D6BD] rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#1F1F1F] tracking-tight">
                User Management
              </h1>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-950 text-[11px] font-extrabold uppercase tracking-wider">
                <ShieldCheck className="w-3.5 h-3.5" />
                Super Admin
              </span>
            </div>
            <p className="text-sm text-[#5A534C]">
              Manage MPSS administrators and inspectors.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link href="/admin">
              <Button
                type="button"
                variant="outline"
                className="h-10 px-3.5 text-sm font-semibold border-[#DFCBB2] bg-white text-[#4A4540] hover:bg-[#FAF6F0] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 mr-1.5" />
                Dashboard
              </Button>
            </Link>
            <Button
              type="button"
              variant="outline"
              onClick={fetchUsers}
              className="h-10 px-3.5 text-sm font-semibold border-[#DFCBB2] bg-white text-[#4A4540] hover:bg-[#FAF6F0] cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 mr-1.5 ${loading ? "animate-spin" : ""}`} />
              Refresh List
            </Button>
            <Button
              type="button"
              onClick={openAddModal}
              className="h-10 px-4 bg-[#C8452A] hover:bg-[#B03820] text-white font-bold text-sm cursor-pointer shadow-xs"
            >
              <UserPlus className="w-4 h-4 mr-1.5" />
              Add User
            </Button>
          </div>
        </section>

        {/* Four Database-Backed Summary Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="border-[#E6D6BD] bg-white shadow-xs rounded-2xl">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#7A746E]">
                  Total Users
                </p>
                <p className="text-3xl font-black text-[#1F1F1F] mt-1">{stats.totalUsers}</p>
              </div>
              <div className="w-11 h-11 rounded-2xl bg-[#FAF6F0] border border-[#E6D6BD] flex items-center justify-center text-[#1F1F1F]">
                <Users className="w-5 h-5" />
              </div>
            </CardContent>
          </Card>

          <Card className="border-[#E6D6BD] bg-white shadow-xs rounded-2xl">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#7A746E]">
                  Active Admins
                </p>
                <p className="text-3xl font-black text-[#C8452A] mt-1">{stats.activeAdmins}</p>
              </div>
              <div className="w-11 h-11 rounded-2xl bg-[#C8452A]/10 border border-[#C8452A]/20 flex items-center justify-center text-[#C8452A]">
                <ShieldCheck className="w-5 h-5" />
              </div>
            </CardContent>
          </Card>

          <Card className="border-[#E6D6BD] bg-white shadow-xs rounded-2xl">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#7A746E]">
                  Active Inspectors
                </p>
                <p className="text-3xl font-black text-sky-800 mt-1">{stats.activeInspectors}</p>
              </div>
              <div className="w-11 h-11 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-700">
                <UserCheck className="w-5 h-5" />
              </div>
            </CardContent>
          </Card>

          <Card className="border-[#E6D6BD] bg-white shadow-xs rounded-2xl">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#7A746E]">
                  Deactivated Accounts
                </p>
                <p className="text-3xl font-black text-red-700 mt-1">{stats.deactivatedAccounts}</p>
              </div>
              <div className="w-11 h-11 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center text-red-600">
                <UserX className="w-5 h-5" />
              </div>
            </CardContent>
          </Card>
        </section>

        {/* Feedback Banners */}
        {pageError && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-2xl text-red-800 flex items-center gap-2.5 text-sm font-semibold">
            <ShieldAlert className="w-5 h-5 shrink-0 text-red-600" />
            <span>{pageError}</span>
          </div>
        )}

        {pageNotice && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-950 flex items-center gap-2.5 text-sm font-bold">
            <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600" />
            <span>{pageNotice}</span>
          </div>
        )}

        {/* Registered Users Directory */}
        <Card className="border-[#E6D6BD] bg-white shadow-xs rounded-2xl overflow-hidden">
          <CardHeader className="border-b border-[#F3EAE0] bg-[#FFFDF9] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <CardTitle className="text-lg font-extrabold text-[#1F1F1F]">
                  Staff Accounts Directory
                </CardTitle>
                <CardDescription className="text-xs text-[#7A746E]">
                  Changes apply immediately across PostgreSQL &amp; Supabase Authentication with automatic session revocation.
                </CardDescription>
              </div>
            </div>

            {/* Search & Filters */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-6 relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#7A746E]" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by user name or email..."
                  className="pl-9 h-10 bg-white border-[#DFCBB2] text-sm"
                />
              </div>

              <div className="sm:col-span-3">
                <select
                  aria-label="Filter by role"
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#DFCBB2] bg-white text-sm font-semibold text-[#1F1F1F] cursor-pointer"
                >
                  <option value="all">All Roles</option>
                  <option value="superadmin">SUPERADMIN</option>
                  <option value="admin">ADMIN</option>
                  <option value="inspector">INSPECTOR</option>
                </select>
              </div>

              <div className="sm:col-span-3">
                <select
                  aria-label="Filter by account status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#DFCBB2] bg-white text-sm font-semibold text-[#1F1F1F] cursor-pointer"
                >
                  <option value="all">All Statuses</option>
                  <option value="active">Active Only</option>
                  <option value="inactive">Deactivated Only</option>
                </select>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {/* Desktop Table */}
            <div className="hidden lg:block overflow-x-auto">
              <Table>
                <TableHeader className="bg-[#FAF6F0]/80">
                  <TableRow>
                    <TableHead className="font-bold text-[#4A4540]">User Name</TableHead>
                    <TableHead className="font-bold text-[#4A4540]">Email Address</TableHead>
                    <TableHead className="font-bold text-[#4A4540]">Role</TableHead>
                    <TableHead className="font-bold text-[#4A4540]">Account Status</TableHead>
                    <TableHead className="font-bold text-[#4A4540]">Date Added</TableHead>
                    <TableHead className="font-bold text-[#4A4540]">Last Role Update</TableHead>
                    <TableHead className="font-bold text-[#4A4540] text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-10 text-sm text-[#7A746E]">
                        Loading staff accounts...
                      </TableCell>
                    </TableRow>
                  ) : users.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-10 text-sm text-[#7A746E]">
                        No accounts match your search or filters.
                      </TableCell>
                    </TableRow>
                  ) : (
                    users.map((u) => {
                      const roleBadgeClass =
                        ROLE_BADGE_STYLES[u.role] || "bg-slate-100 text-slate-800 border-slate-300";
                      return (
                        <TableRow key={u.id} className="hover:bg-[#FAF6F0]/45">
                          <TableCell className="py-3.5 font-bold text-sm text-[#1F1F1F]">
                            {u.name}
                          </TableCell>
                          <TableCell className="py-3.5 text-sm text-[#4A4540]">
                            <span className="inline-flex items-center gap-1.5">
                              <Mail className="w-3.5 h-3.5 text-[#C8452A]" />
                              {u.email}
                            </span>
                          </TableCell>
                          <TableCell className="py-3.5">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-xs font-extrabold ${roleBadgeClass}`}
                            >
                              {u.roleLabel || formatRoleBadgeLabel(u.role)}
                            </span>
                          </TableCell>
                          <TableCell className="py-3.5">
                            <div className="flex flex-col items-start gap-1">
                              {u.isActive ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 text-xs font-bold">
                                  Active
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-100 text-red-800 border border-red-300 text-xs font-bold">
                                  Deactivated
                                </span>
                              )}
                              {u.mustChangePassword && (
                                <span className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                                  Password change pending
                                </span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="py-3.5 text-xs text-[#5A534C] whitespace-nowrap">
                            {formatDateTime(u.createdAt, false)}
                          </TableCell>
                          <TableCell className="py-3.5 text-xs text-[#5A534C]">
                            {u.roleUpdatedAt ? (
                              <div>
                                <div className="font-semibold text-[#1F1F1F]">
                                  {formatDateTime(u.roleUpdatedAt)}
                                </div>
                                {u.roleUpdatedBy && (
                                  <div className="text-[11px] text-[#7A746E]">
                                    by {u.roleUpdatedBy}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="text-[#7A746E]">Initial setup</span>
                            )}
                          </TableCell>
                          <TableCell className="py-3.5 text-right">{renderUserActions(u)}</TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Mobile & Tablet Card Stack */}
            <div className="lg:hidden divide-y divide-[#F3EAE0]">
              {loading ? (
                <div className="p-6 text-center text-sm text-[#7A746E]">
                  Loading staff accounts...
                </div>
              ) : users.length === 0 ? (
                <div className="p-6 text-center text-sm text-[#7A746E]">
                  No accounts match your search or filters.
                </div>
              ) : (
                users.map((u) => {
                  const roleBadgeClass =
                    ROLE_BADGE_STYLES[u.role] || "bg-slate-100 text-slate-800 border-slate-300";
                  return (
                    <div key={u.id} className="p-4 sm:p-5 space-y-3.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-base text-[#1F1F1F]">{u.name}</div>
                          <div className="text-xs text-[#5A534C] break-all mt-0.5">{u.email}</div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-extrabold ${roleBadgeClass}`}
                          >
                            {u.roleLabel || formatRoleBadgeLabel(u.role)}
                          </span>
                          {u.isActive ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 text-[11px] font-bold">
                              Active
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-red-100 text-red-800 border border-red-300 text-[11px] font-bold">
                              Deactivated
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs text-[#5A534C] bg-[#FAF6F0]/70 p-2.5 rounded-xl border border-[#EFE6D8]">
                        <div>
                          <span className="block text-[10px] font-bold uppercase text-[#7A746E]">
                            Date Added
                          </span>
                          <span className="font-semibold text-[#1F1F1F]">
                            {formatDateTime(u.createdAt, false)}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[10px] font-bold uppercase text-[#7A746E]">
                            Last Role Update
                          </span>
                          <span className="font-semibold text-[#1F1F1F]">
                            {u.roleUpdatedAt ? formatDateTime(u.roleUpdatedAt) : "Initial setup"}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">{renderUserActions(u)}</div>
                    </div>
                  );
                })
              )}
            </div>
          </CardContent>
        </Card>

        {/* Role & Security Audit History */}
        <Card className="border-[#E6D6BD] bg-white shadow-xs rounded-2xl overflow-hidden">
          <CardHeader className="border-b border-[#F3EAE0] bg-[#FFFDF9] p-5">
            <CardTitle className="text-base font-extrabold text-[#1F1F1F]">
              Role &amp; Password Audit Log
            </CardTitle>
            <CardDescription className="text-xs text-[#7A746E]">
              Tracks account creation, role switches, status toggles, and password resets without storing passwords.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader className="bg-[#FAF6F0]/80">
                <TableRow>
                  <TableHead className="text-xs font-bold text-[#4A4540]">When</TableHead>
                  <TableHead className="text-xs font-bold text-[#4A4540]">Event</TableHead>
                  <TableHead className="text-xs font-bold text-[#4A4540]">Account</TableHead>
                  <TableHead className="text-xs font-bold text-[#4A4540]">Details</TableHead>
                  <TableHead className="text-xs font-bold text-[#4A4540]">Performed By</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {auditLogs.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-6 text-xs text-[#7A746E]">
                      No audit events recorded yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  auditLogs.map((log) => (
                    <TableRow key={log.id} className="text-xs">
                      <TableCell className="whitespace-nowrap text-[#5A534C]">
                        {formatDateTime(log.createdAt)}
                      </TableCell>
                      <TableCell>
                        <span className="px-2 py-0.5 rounded bg-[#F7EFE3] border border-[#E6D6BD] font-mono font-bold text-[11px] text-[#1F1F1F]">
                          {log.action}
                        </span>
                      </TableCell>
                      <TableCell className="font-semibold text-[#1F1F1F]">
                        {log.targetEmail}
                      </TableCell>
                      <TableCell className="text-[#4A4540]">{log.details}</TableCell>
                      <TableCell className="font-medium text-[#5A534C]">
                        {log.changedByEmail}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </main>

      {/* ── Add User Modal (Clean 3-field form + setup confirmation) ─────────── */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="w-[calc(100vw-1.5rem)] max-w-lg sm:max-w-lg bg-[#FFFDF9] border-[#E6D6BD]">
          <DialogHeader>
            <DialogTitle className="text-lg font-extrabold text-[#1F1F1F] flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-[#C8452A]" />
              {createResult ? "Account Created" : "Add Staff Account"}
            </DialogTitle>
            <DialogDescription className="text-xs text-[#7A746E]">
              {createResult
                ? "Review the setup confirmation and instructions below."
                : "Create a new Admin or Inspector account using Supabase Authentication."}
            </DialogDescription>
          </DialogHeader>

          {createResult ? (
            <div className="space-y-4 pt-2 text-sm">
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl space-y-1.5">
                <div className="flex items-center gap-2 font-bold text-emerald-950">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  <span>{createResult.message}</span>
                </div>
                <p className="text-xs text-emerald-900">
                  Name: <strong>{createResult.user.name}</strong> &bull; Email:{" "}
                  <strong>{createResult.user.email}</strong> &bull; Role:{" "}
                  <strong>{formatRoleBadgeLabel(createResult.user.role)}</strong>
                </p>
              </div>

              {createResult.warning && (
                <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-950 space-y-2">
                  <p className="font-semibold">{createResult.warning}</p>
                  {createResult.setupLink && (
                    <div className="flex items-center gap-2 bg-white border border-amber-200 rounded-lg p-2">
                      <input
                        type="text"
                        readOnly
                        value={createResult.setupLink}
                        className="flex-1 text-[11px] font-mono text-slate-700 bg-transparent outline-none"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleCopy(createResult.setupLink!, "createLink")}
                        className="h-7 px-2.5 text-xs font-bold shrink-0 cursor-pointer"
                      >
                        {copiedText === "createLink" ? (
                          <>
                            <Check className="w-3.5 h-3.5 mr-1 text-emerald-600" /> Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 mr-1" /> Copy Link
                          </>
                        )}
                      </Button>
                    </div>
                  )}
                </div>
              )}

              <div className="p-3.5 bg-[#FAF6F0] border border-[#E6D6BD] rounded-xl text-xs text-[#4A4540] space-y-1">
                <p className="font-bold text-[#1F1F1F]">Setup Instructions for User:</p>
                {createResult.emailSent ? (
                  <p>
                    An invitation email has been sent to <strong>{createResult.user.email}</strong>. The user should click the link in their email to set their password before signing in.
                  </p>
                ) : (
                  <p>
                    Share the one-time setup link above securely, or use <strong>Reset Password → Generate Temporary Password</strong> from the user row to provide an immediate temporary password.
                  </p>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <Button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="bg-[#C8452A] hover:bg-[#B03820] text-white font-bold cursor-pointer"
                >
                  Done
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleCreateUser} className="space-y-4 pt-2">
              {createError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 font-semibold">
                  {createError}
                </div>
              )}

              <div>
                <label className="text-xs font-bold text-[#4A4540] block mb-1">
                  Full Name <span className="text-[#C8452A]">*</span>
                </label>
                <Input
                  required
                  value={createForm.name}
                  onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                  placeholder="Enter full name"
                  className="bg-white border-[#DFCBB2]"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-[#4A4540] block mb-1">
                  Email Address <span className="text-[#C8452A]">*</span>
                </label>
                <Input
                  required
                  type="email"
                  value={createForm.email}
                  onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                  placeholder="name@company.com"
                  className="bg-white border-[#DFCBB2]"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-[#4A4540] block mb-1">
                  Role <span className="text-[#C8452A]">*</span>
                </label>
                <select
                  value={createForm.role}
                  onChange={(e) =>
                    setCreateForm({
                      ...createForm,
                      role: e.target.value as "admin" | "inspector",
                    })
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[#DFCBB2] bg-white text-sm font-bold text-[#1F1F1F]"
                >
                  <option value="inspector">Inspector — QA Inspection Dashboard Access</option>
                  <option value="admin">Admin — Dashboard &amp; Customer Enquiries</option>
                </select>
                <p className="text-[11px] text-[#7A746E] mt-1">
                  Only Admin and Inspector roles can be created here. Super Admin access cannot be assigned.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={creating}
                  onClick={() => setAddOpen(false)}
                  className="border-[#DFCBB2] text-[#4A4540] cursor-pointer"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={creating}
                  className="bg-[#C8452A] hover:bg-[#B03820] text-white font-bold cursor-pointer"
                >
                  {creating ? "Creating Account..." : "Create User"}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* ── Password Management Modal (A: Reset, B: View Temporary Handover, C: Reset Link) */}
      <Dialog open={Boolean(resetTarget)} onOpenChange={(o) => !o && closeResetModal()}>
        <DialogContent className="w-[calc(100vw-1.5rem)] max-w-xl sm:max-w-xl bg-[#FFFDF9] border-[#E6D6BD]">
          {resetTarget && (
            <>
              <DialogHeader className="pb-3 border-b border-[#EFE6D8]">
                <DialogTitle className="text-lg font-extrabold text-[#1F1F1F] flex items-center gap-2">
                  <KeyRound className="w-5 h-5 text-[#C8452A]" />
                  Password Management
                </DialogTitle>
                <DialogDescription className="text-xs text-[#5A534C]">
                  Manage password access for <strong>{resetTarget.name}</strong> ({resetTarget.email}). Existing user passwords are never stored or displayed in plaintext.
                </DialogDescription>
              </DialogHeader>

              {/* 3-Option Selector */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#EFE6D8] border border-[#DFCBB2]">
                {[
                  { id: "reset", label: "A. Reset Password" },
                  { id: "handover", label: "B. View Temp Password" },
                  { id: "link", label: "C. Send Reset Link" },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setResetTab(tab.id as "reset" | "handover" | "link");
                      setResetFeedback(null);
                    }}
                    className={`py-2 px-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      resetTab === tab.id
                        ? "bg-[#C8452A] text-white shadow-xs"
                        : "text-[#4A4540] hover:bg-white/60"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {resetFeedback && (
                <div
                  className={`p-3.5 rounded-xl border text-xs space-y-2 ${
                    resetFeedback.type === "success"
                      ? "bg-emerald-50 border-emerald-200 text-emerald-950"
                      : "bg-red-50 border-red-200 text-red-900"
                  }`}
                >
                  <div className="flex items-start gap-2 font-semibold">
                    {resetFeedback.type === "success" ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    )}
                    <span>{resetFeedback.message}</span>
                  </div>

                  {resetFeedback.setupLink && (
                    <div className="bg-white border border-slate-200 rounded-lg p-2 space-y-1.5">
                      <p className="text-[11px] font-bold text-slate-700">
                        Fallback Direct Recovery Link (share securely):
                      </p>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          readOnly
                          value={resetFeedback.setupLink}
                          className="flex-1 text-[11px] font-mono text-slate-700 bg-transparent outline-none"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => handleCopy(resetFeedback.setupLink!, "link")}
                          className="h-7 px-2.5 text-xs font-bold shrink-0 cursor-pointer"
                        >
                          {copiedText === "link" ? (
                            <>
                              <Check className="w-3.5 h-3.5 mr-1 text-emerald-600" /> Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 mr-1" /> Copy Link
                            </>
                          )}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Option A: Reset Password (Generate Temporary Password) */}
              {resetTab === "reset" && (
                <form onSubmit={handleSetTemporaryPassword} className="space-y-4 pt-1">
                  {generatedOncePassword ? (
                    <div className="p-4 bg-white border border-emerald-300 rounded-xl space-y-3">
                      <p className="text-xs font-bold text-[#1F1F1F]">
                        Newly Generated Temporary Password (shown once for secure handover):
                      </p>
                      <div className="flex items-center gap-2">
                        <div className="relative flex-1">
                          <Input
                            type={showTempPassword ? "text" : "password"}
                            readOnly
                            value={generatedOncePassword}
                            className="pr-10 font-mono text-sm font-bold bg-[#FAF6F0] border-[#DFCBB2]"
                          />
                          <button
                            type="button"
                            aria-label={showTempPassword ? "Hide password" : "Show password"}
                            onClick={() => setShowTempPassword((v) => !v)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7A746E] hover:text-[#1F1F1F] cursor-pointer"
                          >
                            {showTempPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => handleCopy(generatedOncePassword, "temp")}
                          className="h-9 px-3 border-[#DFCBB2] text-xs font-bold shrink-0 cursor-pointer"
                        >
                          {copiedText === "temp" ? (
                            <>
                              <Check className="w-3.5 h-3.5 mr-1 text-emerald-600" /> Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 mr-1" /> Copy
                            </>
                          )}
                        </Button>
                      </div>
                      <p className="text-[11px] text-[#5A534C]">
                        <strong>Note:</strong> This is a newly generated temporary password, not the user&apos;s previous password. Share it securely via a private channel; the encrypted handover copy expires automatically in 15 minutes (or once the user signs in and updates their password).
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-bold text-[#4A4540]">
                            New Temporary Password <span className="text-[#C8452A]">*</span>
                          </label>
                          <button
                            type="button"
                            onClick={() => setTempPassword(generateSecureTempPassword())}
                            className="inline-flex items-center gap-1 text-xs font-bold text-[#C8452A] hover:underline cursor-pointer"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            Generate Strong Password
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <div className="relative flex-1">
                            <Input
                              type={showTempPassword ? "text" : "password"}
                              required
                              minLength={8}
                              value={tempPassword}
                              onChange={(e) => setTempPassword(e.target.value)}
                              placeholder="Minimum 8 characters"
                              className="pr-10 font-mono text-sm bg-white border-[#DFCBB2]"
                            />
                            <button
                              type="button"
                              aria-label={showTempPassword ? "Hide password" : "Show password"}
                              onClick={() => setShowTempPassword((v) => !v)}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7A746E] hover:text-[#1F1F1F] cursor-pointer"
                            >
                              {showTempPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>

                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => handleCopy(tempPassword, "temp")}
                            className="h-9 px-3 border-[#DFCBB2] text-xs font-bold shrink-0 cursor-pointer"
                          >
                            {copiedText === "temp" ? (
                              <>
                                <Check className="w-3.5 h-3.5 mr-1 text-emerald-600" /> Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5 mr-1" /> Copy
                              </>
                            )}
                          </Button>
                        </div>
                      </div>

                      <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#FAF6F0] border border-[#E6D6BD] text-xs text-[#1F1F1F] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={requirePasswordChange}
                          onChange={(e) => setRequirePasswordChange(e.target.checked)}
                          className="mt-0.5 accent-[#C8452A]"
                        />
                        <span>
                          <strong>Require password change on next login</strong>
                          <span className="block text-[11px] text-[#7A746E] mt-0.5">
                            Forces the user to choose a private password immediately after signing in with this temporary password.
                          </span>
                        </span>
                      </label>

                      <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 font-medium flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                        <span>
                          This sets a <strong>newly generated temporary password</strong> (not the user&apos;s previous password) via Supabase Admin API. An encrypted handover copy will be retained for 15 minutes until viewed or updated.
                        </span>
                      </div>
                    </>
                  )}

                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={resetBusy}
                      onClick={closeResetModal}
                      className="border-[#DFCBB2] text-[#4A4540] cursor-pointer"
                    >
                      Close
                    </Button>
                    {!generatedOncePassword && (
                      <Button
                        type="submit"
                        disabled={resetBusy}
                        className="bg-[#C8452A] hover:bg-[#B03820] text-white font-bold cursor-pointer"
                      >
                        {resetBusy ? "Setting Password..." : "Set Temporary Password"}
                      </Button>
                    )}
                  </div>
                </form>
              )}

              {/* Option B: View Short-Lived Temporary Password */}
              {resetTab === "handover" && (
                <div className="space-y-4 pt-1">
                  {revealedHandover ? (
                    <div className="p-4 bg-white border border-[#DFCBB2] rounded-xl space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#1F1F1F]">
                          Active Temporary Handover Password
                        </span>
                        <span className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                          Expires: {formatDateTime(revealedHandover.expiresAt)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="relative flex-1">
                          <Input
                            type={showRevealedHandover ? "text" : "password"}
                            readOnly
                            value={revealedHandover.temporaryPassword}
                            className="pr-10 font-mono text-sm font-bold bg-[#FAF6F0] border-[#DFCBB2]"
                          />
                          <button
                            type="button"
                            aria-label={showRevealedHandover ? "Hide temporary password" : "Show temporary password"}
                            onClick={() => setShowRevealedHandover((v) => !v)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7A746E] hover:text-[#1F1F1F] cursor-pointer"
                          >
                            {showRevealedHandover ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => handleCopy(revealedHandover.temporaryPassword, "handover")}
                          className="h-9 px-3 border-[#DFCBB2] text-xs font-bold shrink-0 cursor-pointer"
                        >
                          {copiedText === "handover" ? (
                            <>
                              <Check className="w-3.5 h-3.5 mr-1 text-emerald-600" /> Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 mr-1" /> Copy
                            </>
                          )}
                        </Button>
                      </div>
                      <p className="text-[11px] text-[#7A746E]">
                        This handover reveal was recorded in the Super Admin audit log. It expires automatically after 15 minutes or as soon as the user updates their password.
                      </p>
                    </div>
                  ) : (
                    <div className="p-4 bg-[#FAF6F0] border border-[#E6D6BD] rounded-xl text-xs text-[#4A4540] space-y-2">
                      <p className="font-bold text-[#1F1F1F]">
                        Short-Lived Temporary Handover Reveal
                      </p>
                      {resetTarget.hasActiveHandover ? (
                        <p>
                          An encrypted temporary password handover is active for{" "}
                          <strong>{resetTarget.email}</strong> (expires{" "}
                          <strong>{formatDateTime(resetTarget.tempHandoverExpiresAt)}</strong>). Revealing it requires Super Admin authorization and writes an audit log entry.
                        </p>
                      ) : (
                        <p>
                          No active temporary password handover exists for this account (either none was generated recently, it expired, or the user already set a private password). Existing user passwords can never be retrieved; use <strong>Option A: Reset Password</strong> to generate a new temporary password.
                        </p>
                      )}
                    </div>
                  )}

                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={resetBusy}
                      onClick={closeResetModal}
                      className="border-[#DFCBB2] text-[#4A4540] cursor-pointer"
                    >
                      Close
                    </Button>
                    {!revealedHandover && resetTarget.hasActiveHandover && (
                      <Button
                        type="button"
                        disabled={resetBusy}
                        onClick={handleRevealHandoverPassword}
                        className="bg-[#C8452A] hover:bg-[#B03820] text-white font-bold cursor-pointer"
                      >
                        <Eye className="w-4 h-4 mr-1.5" />
                        {resetBusy ? "Decrypting..." : "Reveal Temporary Password"}
                      </Button>
                    )}
                  </div>
                </div>
              )}

              {/* Option C: Send Password Reset Link */}
              {resetTab === "link" && (
                <div className="space-y-4 pt-1">
                  <div className="p-4 bg-[#FAF6F0] border border-[#E6D6BD] rounded-xl text-xs text-[#4A4540] space-y-1.5">
                    <p className="font-bold text-[#1F1F1F]">Send Password Reset Link via Supabase</p>
                    <p>
                      Sends a secure one-time recovery email to{" "}
                      <strong className="text-[#1F1F1F]">{resetTarget.email}</strong> redirecting to the MPSS password reset page (<code className="text-[11px]">/reset-password</code>).
                    </p>
                  </div>

                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={resetBusy}
                      onClick={closeResetModal}
                      className="border-[#DFCBB2] text-[#4A4540] cursor-pointer"
                    >
                      Close
                    </Button>
                    <Button
                      type="button"
                      disabled={resetBusy}
                      onClick={handleSendResetLink}
                      className="bg-[#C8452A] hover:bg-[#B03820] text-white font-bold cursor-pointer"
                    >
                      <Send className="w-4 h-4 mr-1.5" />
                      {resetBusy ? "Sending..." : "Send Password Reset Link"}
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* ── Change Role Confirmation Modal ────────────────────────────────────── */}
      <Dialog
        open={Boolean(roleConfirmTarget)}
        onOpenChange={(o) => !o && setRoleConfirmTarget(null)}
      >
        <DialogContent className="w-[calc(100vw-1.5rem)] max-w-md sm:max-w-md bg-[#FFFDF9] border-[#E6D6BD]">
          {roleConfirmTarget && (
            <>
              <DialogHeader>
                <DialogTitle className="text-lg font-extrabold text-[#1F1F1F]">
                  Are you sure you want to change this user&apos;s role?
                </DialogTitle>
                <DialogDescription className="text-xs text-[#5A534C]">
                  <strong>{roleConfirmTarget.user.name}</strong> ({roleConfirmTarget.user.email}) will change from{" "}
                  <strong>{formatRoleBadgeLabel(roleConfirmTarget.user.role)}</strong> to{" "}
                  <strong>{formatRoleBadgeLabel(roleConfirmTarget.nextRole)}</strong>. Existing login sessions will be revoked immediately.
                </DialogDescription>
              </DialogHeader>
              <div className="flex justify-end gap-2 pt-3">
                <Button
                  type="button"
                  variant="outline"
                  disabled={confirmBusy}
                  onClick={() => setRoleConfirmTarget(null)}
                  className="border-[#DFCBB2] cursor-pointer"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={confirmBusy}
                  onClick={executeConfirmUpdate}
                  className="bg-[#C8452A] hover:bg-[#B03820] text-white font-bold cursor-pointer"
                >
                  {confirmBusy ? "Updating..." : "Confirm Role Change"}
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* ── Activate / Deactivate Confirmation Modal ─────────────────────────── */}
      <Dialog
        open={Boolean(statusConfirmTarget)}
        onOpenChange={(o) => !o && setStatusConfirmTarget(null)}
      >
        <DialogContent className="w-[calc(100vw-1.5rem)] max-w-md sm:max-w-md bg-[#FFFDF9] border-[#E6D6BD]">
          {statusConfirmTarget && (
            <>
              <DialogHeader>
                <DialogTitle className="text-lg font-extrabold text-[#1F1F1F]">
                  {statusConfirmTarget.nextActive ? "Activate Account" : "Deactivate Account"}
                </DialogTitle>
                <DialogDescription className="text-xs text-[#5A534C]">
                  {statusConfirmTarget.nextActive
                    ? `Restore sign-in and permissions for ${statusConfirmTarget.user.name} (${statusConfirmTarget.user.email})?`
                    : `Deactivate ${statusConfirmTarget.user.name} (${statusConfirmTarget.user.email})? All active sessions will be signed out and login blocked immediately.`}
                </DialogDescription>
              </DialogHeader>
              <div className="flex justify-end gap-2 pt-3">
                <Button
                  type="button"
                  variant="outline"
                  disabled={confirmBusy}
                  onClick={() => setStatusConfirmTarget(null)}
                  className="border-[#DFCBB2] cursor-pointer"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={confirmBusy}
                  onClick={executeConfirmUpdate}
                  className={
                    statusConfirmTarget.nextActive
                      ? "bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                      : "bg-red-600 hover:bg-red-700 text-white font-bold cursor-pointer"
                  }
                >
                  {confirmBusy
                    ? "Applying..."
                    : statusConfirmTarget.nextActive
                    ? "Activate Account"
                    : "Deactivate Account"}
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* ── View User Details Modal ───────────────────────────────────────────── */}
      <Dialog open={Boolean(detailUser)} onOpenChange={(o) => !o && setDetailUser(null)}>
        <DialogContent className="w-[calc(100vw-1.5rem)] max-w-lg sm:max-w-lg bg-[#FFFDF9] border-[#E6D6BD]">
          {detailUser && (
            <>
              <DialogHeader className="pb-3 border-b border-[#EFE6D8]">
                <DialogTitle className="text-lg font-extrabold text-[#1F1F1F] flex flex-wrap items-center gap-2">
                  <span>{detailUser.name}</span>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-xs font-extrabold ${
                      ROLE_BADGE_STYLES[detailUser.role] || "bg-slate-100"
                    }`}
                  >
                    {detailUser.roleLabel || formatRoleBadgeLabel(detailUser.role)}
                  </span>
                </DialogTitle>
                <DialogDescription className="text-xs text-[#5A534C]">
                  {detailUser.email}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 pt-2 text-xs">
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white p-4 rounded-xl border border-[#E6D6BD]">
                  <div>
                    <dt className="font-bold uppercase text-[10px] text-[#7A746E]">
                      Account Status
                    </dt>
                    <dd className="font-bold text-[#1F1F1F] mt-0.5">
                      {detailUser.isActive ? "Active" : "Deactivated"}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-bold uppercase text-[10px] text-[#7A746E]">
                      Password Status
                    </dt>
                    <dd className="font-bold text-[#1F1F1F] mt-0.5">
                      {detailUser.mustChangePassword ? "Temporary Password (Change Required)" : "Configured"}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-bold uppercase text-[10px] text-[#7A746E]">
                      Date Added
                    </dt>
                    <dd className="font-semibold text-[#1F1F1F] mt-0.5 inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-[#C8452A]" />
                      {formatDateTime(detailUser.createdAt)}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-bold uppercase text-[10px] text-[#7A746E]">
                      Last Sign In
                    </dt>
                    <dd className="font-semibold text-[#1F1F1F] mt-0.5">
                      {formatDateTime(detailUser.lastLogin)}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="font-bold uppercase text-[10px] text-[#7A746E]">
                      Last Role Update
                    </dt>
                    <dd className="font-semibold text-[#1F1F1F] mt-0.5">
                      {detailUser.roleUpdatedAt
                        ? `${formatDateTime(detailUser.roleUpdatedAt)} by ${detailUser.roleUpdatedBy || "Super Admin"}`
                        : "Initial setup"}
                    </dd>
                  </div>
                </dl>

                <div className="space-y-2">
                  <p className="font-bold uppercase text-[10px] text-[#7A746E]">
                    Recent Activity for This Account
                  </p>
                  <div className="max-h-40 overflow-y-auto space-y-1.5">
                    {auditLogs.filter((l) => l.targetUserId === detailUser.id).length === 0 ? (
                      <p className="text-[#7A746E]">No role or password events recorded.</p>
                    ) : (
                      auditLogs
                        .filter((l) => l.targetUserId === detailUser.id)
                        .map((l) => (
                          <div
                            key={l.id}
                            className="p-2.5 rounded-lg bg-white border border-[#EFE6D8] flex flex-col gap-0.5"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-mono font-bold text-[11px] text-[#C8452A]">
                                {l.action}
                              </span>
                              <span className="text-[11px] text-[#7A746E]">
                                {formatDateTime(l.createdAt)}
                              </span>
                            </div>
                            <span className="text-[#1F1F1F]">{l.details}</span>
                          </div>
                        ))
                    )}
                  </div>
                </div>

                <div className="flex justify-end">
                  <Button
                    type="button"
                    onClick={() => setDetailUser(null)}
                    variant="outline"
                    className="border-[#DFCBB2] cursor-pointer"
                  >
                    Close
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
