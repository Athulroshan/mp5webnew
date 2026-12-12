"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Search,
  RefreshCw,
  Download,
  Mail,
  Eye,
  FileSpreadsheet,
  AlertCircle,
  CheckCircle2,
  Clock,
  Send,
  Image as ImageIcon,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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

const ENQUIRY_STATUSES = [
  "New",
  "Under Review",
  "Contacted",
  "In Progress",
  "Completed",
  "Rejected",
] as const;

export default function EnquiriesManager() {
  const [enquiries, setEnquiries] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [emailStatusFilter, setEmailStatusFilter] = useState("all");

  const [selectedEnquiry, setSelectedEnquiry] = useState<any | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);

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
      if (emailStatusFilter !== "all") params.set("emailStatus", emailStatusFilter);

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
    } catch (err: any) {
      setError(err?.message || "Could not load enquiries");
    } finally {
      setLoading(false);
    }
  }, [searchQuery, statusFilter, emailStatusFilter]);

  useEffect(() => {
    fetchEnquiries();
  }, [fetchEnquiries]);

  const handleStatusChange = async (id: string, nextStatus: string) => {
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
      setEnquiries((prev) =>
        prev.map((item) => (item.id === id ? json.enquiry : item))
      );
      if (selectedEnquiry?.id === id) {
        setSelectedEnquiry(json.enquiry);
      }
    } catch {
      alert("Error updating enquiry status");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleRetryEmail = async (id: string) => {
    setRetryingId(id);
    try {
      const res = await fetch(`/api/admin/enquiries/${id}/retry-email`, {
        method: "POST",
        headers: getAuthHeaders(),
        credentials: "include",
      });
      const json = await res.json();
      if (json.enquiry) {
        setEnquiries((prev) =>
          prev.map((item) => (item.id === id ? json.enquiry : item))
        );
        if (selectedEnquiry?.id === id) {
          setSelectedEnquiry(json.enquiry);
        }
      }
      if (!res.ok || !json.success) {
        alert(json.error || "Email retry failed");
      } else {
        alert("Notification email sent successfully!");
      }
    } catch {
      alert("Error retrying email notification");
    } finally {
      setRetryingId(null);
    }
  };

  const handleExport = (format: "csv" | "xlsx") => {
    const params = new URLSearchParams({ format });
    if (statusFilter !== "all") params.set("status", statusFilter);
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

  const emailBadge = (status: string) => {
    if (status === "Sent") {
      return (
        <Badge className="bg-emerald-100 text-emerald-800 border-0 text-[10px] inline-flex items-center gap-1">
          <CheckCircle2 className="w-3 h-3" /> Sent
        </Badge>
      );
    }
    if (status === "Failed") {
      return (
        <Badge className="bg-red-100 text-red-700 border-0 text-[10px] inline-flex items-center gap-1">
          <AlertCircle className="w-3 h-3" /> Failed
        </Badge>
      );
    }
    return (
      <Badge className="bg-amber-100 text-amber-800 border-0 text-[10px] inline-flex items-center gap-1">
        <Clock className="w-3 h-3" /> Pending
      </Badge>
    );
  };

  return (
    <div className="space-y-4">
      <Card className="shadow-sm border-slate-200">
        <CardHeader className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 pb-4 border-b border-slate-100">
          <div>
            <CardTitle className="text-lg">Custom Design Enquiries ({enquiries.length})</CardTitle>
            <CardDescription>
              View customer submissions, generated 4-side previews, uploaded references, and email delivery logs.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <Input
                placeholder="Search name, email, ref..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 text-xs h-9"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 px-2.5 rounded-md border border-slate-200 bg-white text-xs text-slate-700"
            >
              <option value="all">All Statuses</option>
              {ENQUIRY_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <select
              value={emailStatusFilter}
              onChange={(e) => setEmailStatusFilter(e.target.value)}
              className="h-9 px-2.5 rounded-md border border-slate-200 bg-white text-xs text-slate-700"
            >
              <option value="all">All Email Logs</option>
              <option value="Sent">Email Sent</option>
              <option value="Failed">Email Failed</option>
              <option value="Pending">Email Pending</option>
            </select>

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
              <Download className="w-3.5 h-3.5 mr-1" /> CSV
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleExport("xlsx")}
              className="h-9 text-xs bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 mr-1" /> Excel
            </Button>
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
                <TableHead>Enquiry #</TableHead>
                <TableHead>Date (IST)</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Organisation</TableHead>
                <TableHead>Order Qty</TableHead>
                <TableHead>Style</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Email</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {enquiries.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-10 text-xs text-slate-500">
                    {loading ? "Loading enquiries..." : "No enquiries found matching current filters."}
                  </TableCell>
                </TableRow>
              ) : (
                enquiries.map((enq) => {
                  const prod = enq.productDetails || {};
                  return (
                    <TableRow key={enq.id} className="hover:bg-slate-50/80">
                      <TableCell className="font-mono text-xs font-bold text-slate-800">
                        {enq.enquiryNumber}
                      </TableCell>
                      <TableCell className="text-xs text-slate-600 whitespace-nowrap">
                        {formatIstDate(enq.createdAt)}
                      </TableCell>
                      <TableCell>
                        <div className="text-xs font-semibold text-slate-900">{enq.fullName}</div>
                        <div className="text-[11px] text-slate-500">{enq.email}</div>
                        <div className="text-[11px] text-slate-500">{enq.phone}</div>
                      </TableCell>
                      <TableCell className="text-xs text-slate-700">
                        {enq.organisation || "—"}
                      </TableCell>
                      <TableCell className="text-xs font-semibold text-slate-900">
                        {enq.orderQuantity}
                      </TableCell>
                      <TableCell className="text-xs text-slate-700">
                        {prod.style || "Custom T-Shirt"}
                      </TableCell>
                      <TableCell>
                        <select
                          value={enq.enquiryStatus}
                          disabled={updatingId === enq.id}
                          onChange={(e) => handleStatusChange(enq.id, e.target.value)}
                          className="h-8 px-2 rounded-md border border-slate-200 bg-white text-xs text-slate-800"
                        >
                          {ENQUIRY_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5">
                          {emailBadge(enq.emailDeliveryStatus)}
                          {enq.emailDeliveryStatus !== "Sent" && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={retryingId === enq.id}
                              onClick={() => handleRetryEmail(enq.id)}
                              title="Retry company notification email"
                              className="h-7 px-2 text-[11px] text-[#C8452A] hover:bg-orange-50"
                            >
                              <Send className="w-3 h-3 mr-1" />
                              {retryingId === enq.id ? "Sending..." : "Retry"}
                            </Button>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setSelectedEnquiry(enq)}
                          className="h-8 text-xs"
                        >
                          <Eye className="w-3.5 h-3.5 mr-1" /> View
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

      {/* Enquiry Detail Modal */}
      <Dialog
        open={Boolean(selectedEnquiry)}
        onOpenChange={(open) => !open && setSelectedEnquiry(null)}
      >
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto bg-white">
          {selectedEnquiry && (
            <>
              <DialogHeader className="border-b pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <DialogTitle className="text-lg flex flex-wrap items-center gap-2">
                      <span>{selectedEnquiry.enquiryNumber}</span>
                      {emailBadge(selectedEnquiry.emailDeliveryStatus)}
                    </DialogTitle>
                    <DialogDescription className="text-xs">
                      Submitted on {formatIstDate(selectedEnquiry.createdAt)} (IST)
                    </DialogDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={selectedEnquiry.enquiryStatus}
                      onChange={(e) =>
                        handleStatusChange(selectedEnquiry.id, e.target.value)
                      }
                      className="h-8 px-2.5 rounded-md border border-slate-200 text-xs font-semibold"
                    >
                      {ENQUIRY_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={retryingId === selectedEnquiry.id}
                      onClick={() => handleRetryEmail(selectedEnquiry.id)}
                      className="h-8 text-xs"
                    >
                      <Mail className="w-3.5 h-3.5 mr-1" />
                      {retryingId === selectedEnquiry.id ? "Sending..." : "Resend Email"}
                    </Button>
                  </div>
                </div>
              </DialogHeader>

              <div className="space-y-6 pt-3 text-xs">
                {selectedEnquiry.emailDeliveryError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700">
                    <strong>Email Error: </strong>
                    {selectedEnquiry.emailDeliveryError}
                  </div>
                )}

                {/* Customer & Order Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                    <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">
                      Customer Information
                    </h4>
                    <p>
                      <strong>Name:</strong> {selectedEnquiry.fullName}
                    </p>
                    <p>
                      <strong>Email:</strong> {selectedEnquiry.email}
                    </p>
                    <p>
                      <strong>Phone:</strong> {selectedEnquiry.phone}
                    </p>
                    <p>
                      <strong>Organisation:</strong> {selectedEnquiry.organisation || "—"}
                    </p>
                  </div>

                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                    <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">
                      Order &amp; Design Specifications
                    </h4>
                    <p>
                      <strong>Order Quantity:</strong> {selectedEnquiry.orderQuantity}
                    </p>
                    <p>
                      <strong>Sizes Breakdown:</strong> {selectedEnquiry.sizesBreakdown || "—"}
                    </p>
                    <p>
                      <strong>Product:</strong> {selectedEnquiry.productDetails?.style || "Custom T-Shirt"} (
                      {selectedEnquiry.productDetails?.material || "Cotton"})
                    </p>
                    <p>
                      <strong>Colours:</strong>{" "}
                      {["body", "sleeves", "collar"]
                        .map((part) => {
                          const hex = selectedEnquiry.designConfiguration?.colors?.[part] || "#ffffff";
                          const cname = selectedEnquiry.designConfiguration?.colorsNames?.[part];
                          return `${part}: ${cname || hex}`;
                        })
                        .join(" | ")}
                    </p>
                    <p>
                      <strong>Customisation:</strong>{" "}
                      {selectedEnquiry.designConfiguration?.customisationSummary || "Standard"}
                    </p>
                    <p>
                      <strong>Notes:</strong> {selectedEnquiry.additionalNotes || "—"}
                    </p>
                  </div>
                </div>

                {/* Generated Samples */}
                <div className="space-y-3">
                  <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4 text-[#C8452A]" />
                    Generated Design Samples ({(selectedEnquiry.generatedSampleUrls || []).length})
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {(selectedEnquiry.generatedSampleUrls || []).map((file: any, idx: number) => (
                      <div
                        key={idx}
                        className="border border-slate-200 rounded-xl p-2 bg-slate-50 flex flex-col justify-between gap-2"
                      >
                        <img
                          src={getFileUrl(selectedEnquiry.id, file.storagePath, false)}
                          alt={file.label}
                          className="w-full h-36 object-contain bg-white rounded-lg border border-slate-100"
                        />
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-semibold text-[11px] truncate">{file.label}</span>
                          <a
                            href={getFileUrl(selectedEnquiry.id, file.storagePath, true)}
                            download={file.filename}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#C8452A] hover:underline"
                          >
                            <Download className="w-3 h-3" /> Save
                          </a>
                        </div>
                      </div>
                    ))}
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
                      {selectedEnquiry.referenceImageUrls.map((file: any, idx: number) => (
                        <div
                          key={idx}
                          className="border border-slate-200 rounded-xl p-2 bg-slate-50 flex flex-col justify-between gap-2"
                        >
                          <img
                            src={getFileUrl(selectedEnquiry.id, file.storagePath, false)}
                            alt={file.label}
                            className="w-full h-32 object-contain bg-white rounded-lg border border-slate-100"
                          />
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-semibold text-[11px] truncate">{file.label}</span>
                            <a
                              href={getFileUrl(selectedEnquiry.id, file.storagePath, true)}
                              download={file.filename}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#C8452A] hover:underline"
                            >
                              <Download className="w-3 h-3" /> Save
                            </a>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
