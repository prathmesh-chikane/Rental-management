"use client";
// Tenant registration requests: review self-registered tenants, accept or reject.

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  Mail,
  Phone,
  RefreshCw,
  UserCheck,
  X,
} from "lucide-react";
import { api } from "@/lib/api-client";
import { Button } from "@/components/ui/button";

type TenantRequest = {
  _id: string;
  name: string;
  email: string;
  phone: string;
  propertyName: string;
  unit: string;
  aadhaarNumber?: string;
  approvalStatus: "pending" | "approved" | "rejected";
  rejectionReason?: string;
  createdAt?: string;
};

// The API may answer in any of these shapes:
// [..], { data: [..] }, { requests: [..] }, { tenants: [..] },
// { data: { requests: [..] } }, { data: { tenants: [..] } }
function pickRows(res: unknown): unknown[] {
  if (Array.isArray(res)) return res;
  if (res && typeof res === "object") {
    const obj = res as Record<string, unknown>;
    if (Array.isArray(obj.data)) return obj.data;
    if (Array.isArray(obj.requests)) return obj.requests;
    if (Array.isArray(obj.tenants)) return obj.tenants;
    if (obj.data && typeof obj.data === "object") {
      const inner = obj.data as Record<string, unknown>;
      if (Array.isArray(inner.requests)) return inner.requests;
      if (Array.isArray(inner.tenants)) return inner.tenants;
    }
  }
  return [];
}

const str = (value: unknown) =>
  value === null || value === undefined ? "" : String(value);

function toRequestList(res: unknown): TenantRequest[] {
  return (
    pickRows(res)
      .map((row) => {
        const r = (row ?? {}) as Record<string, unknown>;
        const status = str(r.approvalStatus).toLowerCase();
        const approvalStatus: TenantRequest["approvalStatus"] =
          status === "approved"
            ? "approved"
            : status === "rejected"
              ? "rejected"
              : "pending";

        return {
          _id: str(r._id ?? r.id),
          name: str(r.name),
          email: str(r.email),
          phone: str(r.phone),
          propertyName: str(r.propertyName),
          unit: str(r.unit),
          aadhaarNumber: r.aadhaarNumber ? str(r.aadhaarNumber) : undefined,
          approvalStatus,
          rejectionReason: r.rejectionReason
            ? str(r.rejectionReason)
            : undefined,
          createdAt: r.createdAt ? str(r.createdAt) : undefined,
        };
      })
      // This page only lists requests that still need attention.
      .filter((req) => req.approvalStatus !== "approved")
  );
}

export default function TenantRequestsPage() {
  const [requests, setRequests] = useState<TenantRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [processingId, setProcessingId] = useState<string | null>(null);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await api.get<unknown>("/tenants/requests");
      console.log("GET /tenants/requests response:", data);
      setRequests(toRequestList(data));
    } catch (err: unknown) {
      console.error("GET /tenants/requests failed:", err);
      setError(err instanceof Error ? err.message : "Failed to load requests");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadRequests());
  }, [loadRequests]);

  const handleApprove = async (id: string, name: string) => {
    setProcessingId(id);
    setError("");
    setNotice("");
    try {
      await api.patch(`/tenants/${id}/approve`, {});
      setNotice(`${name || "Tenant"} approved.`);
      await loadRequests();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to approve tenant");
    } finally {
      setProcessingId(null);
    }
  };

  const handleReject = async (id: string) => {
    const reason = prompt("Optional rejection reason:") ?? "";
    setProcessingId(id);
    setError("");
    setNotice("");
    try {
      await api.patch(`/tenants/${id}/reject`, { reason });
      await loadRequests();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to reject tenant");
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <UserCheck className="h-6 w-6 text-violet-600" />
            Tenant Registration Requests
          </h1>
          <p className="text-sm text-slate-500">
            Review self-registered tenants and accept or reject their access.
          </p>
        </div>
        <Button variant="outline" onClick={loadRequests} disabled={loading}>
          <RefreshCw
            className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`}
          />
          Refresh
        </Button>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
          <span className="text-emerald-700">
            Next, set their rent and lease dates from{" "}
            <Link href="/tenants" className="font-semibold underline">
              Tenants
            </Link>{" "}
            (Edit, Step 3) so they show on the tenant dashboard.
          </span>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="flex items-center justify-center p-12 text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" />
            Loading requests...
          </div>
        ) : requests.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">
            No pending or rejected tenant registration requests.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {requests.map((req) => (
              <div
                key={req._id}
                className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900">
                      {req.name}
                    </span>
                    {req.approvalStatus === "pending" ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                        <Clock className="h-3 w-3" /> Pending
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-700">
                        Rejected
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-4 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Mail className="h-3.5 w-3.5" /> {req.email}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Phone className="h-3.5 w-3.5" /> {req.phone}
                    </span>
                    <span>
                      {req.propertyName} — {req.unit}
                    </span>
                  </div>
                  {req.rejectionReason && (
                    <p className="text-xs text-red-600">
                      Reason: {req.rejectionReason}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    disabled={processingId === req._id}
                    onClick={() => handleApprove(req._id, req.name)}
                    className="bg-emerald-600 text-white hover:bg-emerald-700"
                  >
                    {processingId === req._id ? (
                      <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                    ) : (
                      <Check className="mr-1 h-4 w-4" />
                    )}
                    {req.approvalStatus === "rejected"
                      ? "Accept again"
                      : "Accept"}
                  </Button>

                  {req.approvalStatus === "pending" && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={processingId === req._id}
                      onClick={() => handleReject(req._id)}
                      className="text-red-600 hover:bg-red-50"
                    >
                      <X className="mr-1 h-4 w-4" />
                      Reject
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
