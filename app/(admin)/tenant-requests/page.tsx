"use client";
// हे Next.js App Router पेज आहे: संबंधित URL वर UI दाखवते आणि API मधून डेटा आणते.

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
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

export default function TenantRequestsPage() {
  const [requests, setRequests] = useState<TenantRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [processingId, setProcessingId] = useState<string | null>(null);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await api.get<TenantRequest[]>("/tenants/requests");
      setRequests(Array.isArray(data) ? data : []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load requests");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadRequests());
  }, [loadRequests]);

  const handleApprove = async (id: string) => {
    setProcessingId(id);
    try {
      await api.patch(`/tenants/${id}/approve`, {});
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
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <UserCheck className="h-6 w-6 text-violet-600" />
            Tenant Registration Requests
          </h1>
          <p className="text-sm text-slate-500">
            Review self-registered tenants and accept or reject their access.
          </p>
        </div>
        <Button variant="outline" onClick={loadRequests} disabled={loading}>
          <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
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

                {req.approvalStatus === "pending" && (
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      disabled={processingId === req._id}
                      onClick={() => handleApprove(req._id)}
                      className="bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                      <Check className="mr-1 h-4 w-4" />
                      Accept
                    </Button>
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
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
