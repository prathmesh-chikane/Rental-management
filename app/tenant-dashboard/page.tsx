"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  FileCheck,
  IndianRupee,
  Loader2,
  LogOut,
  Plus,
  ReceiptText,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";

type UserInfo = {
  id?: string;
  name?: string;
  email?: string;
  role?: string;
};

type TenantRecord = {
  _id?: string;
  name: string;
  email?: string;
  propertyName?: string;
  unit?: string;
  monthlyRent?: number;
  leaseEndDate?: string;
};

type PaymentRecord = {
  _id?: string;
  receiptNo: string;
  tenantName: string;
  amount: number;
  date: string;
  paymentMethod: string;
  status: "Paid" | "Pending" | "Overdue";
};

type MaintenanceRecord = {
  _id?: string;
  title: string;
  priority: string;
  status: string;
  createdAt?: string;
};

export default function TenantDashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<UserInfo | null>(null);
  const [tenantProfile, setTenantProfile] = useState<TenantRecord | null>(null);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [tickets, setTickets] = useState<MaintenanceRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [issueTitle, setIssueTitle] = useState("");
  const [issuePriority, setIssuePriority] = useState("Medium");
  const [submittingIssue, setSubmittingIssue] = useState(false);

  const loadTenantData = useCallback(async (currentUser: UserInfo) => {
    setLoading(true);
    const [tenantsRes, paymentsRes, maintRes] = await Promise.allSettled([
      api.get<TenantRecord[] | { data?: TenantRecord[] }>("/tenants"),
      api.get<PaymentRecord[] | { data?: PaymentRecord[] }>("/rent-payments"),
      api.get<MaintenanceRecord[] | { data?: MaintenanceRecord[] }>("/maintenance"),
    ]);

    const userName = (currentUser.name || "").trim().toLowerCase();
    const userEmail = (currentUser.email || "").trim().toLowerCase();

    if (tenantsRes.status === "fulfilled") {
      const list = Array.isArray(tenantsRes.value)
        ? tenantsRes.value
        : (tenantsRes.value?.data ?? []);
      const match = list.find(
        (t) =>
          (userEmail && (t.email || "").trim().toLowerCase() === userEmail) ||
          (userName && t.name.trim().toLowerCase() === userName),
      );
      setTenantProfile(match || null);
    }

    if (paymentsRes.status === "fulfilled") {
      const list = Array.isArray(paymentsRes.value)
        ? paymentsRes.value
        : (paymentsRes.value?.data ?? []);
      setPayments(
        list.filter((p) => p.tenantName.trim().toLowerCase() === userName),
      );
    }

    if (maintRes.status === "fulfilled") {
      const list = Array.isArray(maintRes.value)
        ? maintRes.value
        : (maintRes.value?.data ?? []);
      setTickets(list.slice(0, 5));
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    const token = localStorage.getItem("access_token");
    if (!token) {
      router.replace("/login");
      return;
    }

    const rawUser = localStorage.getItem("user");
    const parsed: UserInfo = rawUser ? JSON.parse(rawUser) : {};
    if (parsed.role && parsed.role !== "tenant") {
      router.replace("/dashboard");
      return;
    }

    setUser(parsed);
    loadTenantData(parsed);
  }, [router, loadTenantData]);

  const handleLogout = () => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("user");
    router.replace("/login");
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueTitle.trim()) return;
    try {
      setSubmittingIssue(true);
      await api.post("/maintenance", {
        title: issueTitle.trim(),
        property: tenantProfile?.propertyName || "General",
        unit: tenantProfile?.unit || "N/A",
        tenantName: user?.name || "Tenant",
        priority: issuePriority,
        status: "Open",
      });
      setIssueTitle("");
      if (user) await loadTenantData(user);
    } catch {
      alert("Failed to submit maintenance request");
    } finally {
      setSubmittingIssue(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
        <p className="text-sm font-bold text-slate-600">Loading your tenant portal...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Topbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white px-6 py-4">
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">
              Welcome, {user?.name || "Tenant"}
            </h1>
            <p className="text-xs font-medium text-slate-500">
              {tenantProfile
                ? `${tenantProfile.propertyName} · ${tenantProfile.unit}`
                : user?.email || "Tenant Portal"}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={handleLogout}
            className="cursor-pointer gap-2 rounded-xl border-rose-200 bg-rose-50 text-xs font-bold text-rose-600 hover:bg-rose-100"
          >
            <LogOut className="h-4 w-4" />
            Logout
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 p-6">
        {/* Summary Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between text-xs font-bold uppercase text-slate-400">
              <span>Monthly Rent</span>
              <IndianRupee className="h-4 w-4 text-indigo-600" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-slate-900">
              ₹{(tenantProfile?.monthlyRent || 0).toLocaleString("en-IN")}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between text-xs font-bold uppercase text-slate-400">
              <span>Property & Unit</span>
              <Building2 className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-lg font-bold text-slate-900">
              {tenantProfile?.propertyName || "—"}
            </p>
            <p className="text-xs font-semibold text-indigo-600">
              {tenantProfile?.unit || ""}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between text-xs font-bold uppercase text-slate-400">
              <span>Lease Valid Till</span>
              <FileCheck className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-2 text-lg font-bold text-slate-900">
              {tenantProfile?.leaseEndDate || "Ongoing"}
            </p>
          </div>
        </div>

        {/* Payments History */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-4 flex items-center gap-2">
            <ReceiptText className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900">Your Rent Payments</h2>
          </div>

          {payments.length === 0 ? (
            <p className="text-sm text-slate-500">No payment records found yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {payments.map((p) => (
                <div
                  key={p._id ?? p.receiptNo}
                  className="flex items-center justify-between py-3 text-sm"
                >
                  <div>
                    <p className="font-bold text-slate-900">{p.receiptNo}</p>
                    <p className="flex items-center gap-1 text-xs text-slate-500">
                      <Calendar className="h-3 w-3" /> {p.date} · {p.paymentMethod}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-extrabold text-slate-900">
                      ₹{p.amount.toLocaleString("en-IN")}
                    </p>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        p.status === "Paid"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-amber-50 text-amber-700"
                      }`}
                    >
                      {p.status === "Paid" ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <Clock className="h-3 w-3" />
                      )}
                      {p.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Submit Maintenance Request */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-4 flex items-center gap-2">
            <Wrench className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900">Raise Maintenance Request</h2>
          </div>

          <form onSubmit={handleCreateTicket} className="flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              required
              placeholder="Describe your issue (e.g. Tap leakage in kitchen)"
              value={issueTitle}
              onChange={(e) => setIssueTitle(e.target.value)}
              className="h-10 flex-1 rounded-xl border border-slate-300 px-3 text-sm outline-none focus:border-indigo-600"
            />
            <select
              value={issuePriority}
              onChange={(e) => setIssuePriority(e.target.value)}
              className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium outline-none"
            >
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
            </select>
            <Button
              type="submit"
              disabled={submittingIssue}
              className="cursor-pointer gap-1.5 rounded-xl bg-indigo-600 font-bold text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              {submittingIssue ? "Sending..." : "Submit"}
            </Button>
          </form>

          {tickets.length > 0 && (
            <div className="mt-4 divide-y divide-slate-100 border-t border-slate-100 pt-2">
              {tickets.map((t) => (
                <div key={t._id ?? t.title} className="flex items-center justify-between py-2.5 text-xs">
                  <span className="font-semibold text-slate-800">{t.title}</span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-bold text-slate-600">
                    {t.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
