"use client";
// हे Next.js App Router पेज आहे: संबंधित URL वर UI दाखवते आणि API मधून डेटा आणते.

// =============================================================================
// Tenant Payments — SaaS UI (RentalHub)
//
// Logic junach: useTenantPortalStore madhun payments, filter (All/Paid/Pending),
// "Mark as paid" -> PATCH /rent-payments/:id/pay. Fakt UI navin aahe.
// Desktop: sidebar + table. Mobile: cards + khali tab bar.
// =============================================================================

import {
  useEffect,
  useMemo,
  useState,
  type ComponentType,
  type CSSProperties,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Bell,
  CalendarClock,
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  Home,
  LayoutDashboard,
  Loader2,
  ReceiptText,
  RefreshCw,
  UserRound,
  Wallet,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api-client";
import { useTenantPortalStore } from "@/lib/stores/useTenantPortalStore";
import TenantPaymentForm from "@/components/tenant/TenantPaymentForm";

// =============================================================================
// 1. TYPES
// =============================================================================

type PaymentStatus = "Paid" | "Pending" | "Overdue";
type PaymentFilter = "All" | "Paid" | "Pending";
type IconType = ComponentType<{ className?: string }>;

type Payment = {
  _id?: string;
  id?: string;
  receiptNo: string;
  tenantName: string;
  propertyName: string;
  unit: string;
  amount: number;
  paymentMethod: string;
  reference?: string;
  date: string;
  status: PaymentStatus;
};

// =============================================================================
// 2. HELPERS
// =============================================================================

function formatCurrency(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatDate(value?: string) {
  if (!value) return "Not available";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatMonth(value?: string) {
  if (!value) return "Rent payment";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Rent payment";
  return date.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
}

function getPaymentId(payment: Payment) {
  return payment.id ?? payment._id;
}

const STATUS_STYLE: Record<
  PaymentStatus,
  { chip: string; icon: string; dot: string }
> = {
  Paid: {
    chip: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    icon: "bg-emerald-50 text-emerald-600",
    dot: "bg-emerald-500",
  },
  Pending: {
    chip: "bg-orange-50 text-orange-700 ring-orange-600/20",
    icon: "bg-orange-50 text-orange-500",
    dot: "bg-orange-500",
  },
  Overdue: {
    chip: "bg-rose-50 text-rose-700 ring-rose-600/20",
    icon: "bg-rose-50 text-rose-600",
    dot: "bg-rose-500",
  },
};

function statusStyle(status: PaymentStatus) {
  return STATUS_STYLE[status] ?? STATUS_STYLE.Pending;
}

// =============================================================================
// 3. ANIMATION CSS (explicit from/to, reduced-motion la band)
// =============================================================================

const STYLES = `
@keyframes tp-rise {
  from { opacity: 0; transform: translateY(10px); }
  to   { opacity: 1; transform: translateY(0); }
}
@keyframes tp-fill {
  from { transform: scaleX(0); }
  to   { transform: scaleX(1); }
}
.tp-rise { animation: tp-rise 450ms cubic-bezier(0.2, 0.8, 0.2, 1) both; }
.tp-fill { transform-origin: left; animation: tp-fill 1000ms cubic-bezier(0.2, 0.8, 0.2, 1) 250ms both; }
@media (prefers-reduced-motion: reduce) {
  .tp-rise, .tp-fill { animation: none; }
}
`;

const delay = (ms: number): CSSProperties => ({ animationDelay: `${ms}ms` });

// =============================================================================
// 4. NAVIGATION (dashboard sarkhech)
// =============================================================================

const NAV_ITEMS: Array<{
  href: string;
  label: string;
  icon: IconType;
  mobile: boolean;
}> = [
  {
    href: "/tenant-dashboard",
    label: "Overview",
    icon: LayoutDashboard,
    mobile: true,
  },
  {
    href: "/tenant-dashboard/payments",
    label: "Payments",
    icon: CreditCard,
    mobile: true,
  },
  {
    href: "/tenant-dashboard/lease",
    label: "Lease",
    icon: CalendarClock,
    mobile: true,
  },
  {
    href: "/tenant-dashboard/documents",
    label: "Documents",
    icon: FileText,
    mobile: true,
  },
  {
    href: "/tenant-dashboard/notification",
    label: "Notifications",
    icon: Bell,
    mobile: false,
  },
  {
    href: "/tenant-dashboard/profile",
    label: "Profile",
    icon: UserRound,
    mobile: true,
  },
];

function isActive(pathname: string | null, href: string) {
  if (!pathname) return false;
  return href === "/tenant-dashboard"
    ? pathname === href
    : pathname.startsWith(href);
}

// =============================================================================
// 5. SMALL UI PARTS
// =============================================================================

function KpiCell(props: {
  label: string;
  value: string;
  icon: IconType;
  tone: string;
  valueClass?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 p-4 sm:p-5">
      <div className="flex items-center gap-2">
        <span
          className={`flex h-7 w-7 items-center justify-center rounded-lg ${props.tone}`}
        >
          <props.icon className="h-4 w-4" />
        </span>
        <span className="truncate text-xs font-medium text-slate-500">
          {props.label}
        </span>
      </div>
      <p
        className={`truncate text-2xl font-semibold tabular-nums tracking-tight ${props.valueClass ?? "text-slate-950"}`}
      >
        {props.value}
      </p>
      <div className="min-h-[18px] truncate text-xs text-slate-500">
        {props.children}
      </div>
    </div>
  );
}

function StatusChip({ status }: { status: PaymentStatus }) {
  const style = statusStyle(status);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${style.chip}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      {status}
    </span>
  );
}

// =============================================================================
// 6. PAGE
// =============================================================================

export default function PaymentsPage() {
  const pathname = usePathname();

  const tenant = useTenantPortalStore((state) => state.tenant);
  const rawPayments = useTenantPortalStore((state) => state.payments);
  const loading = useTenantPortalStore((state) => state.loading);
  const fetchPortalData = useTenantPortalStore(
    (state) => state.fetchPortalData,
  );

  const payments = rawPayments as Payment[];

  const [filter, setFilter] = useState<PaymentFilter>("All");
  const [payingId, setPayingId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [actionError, setActionError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");

  useEffect(() => {
    void fetchPortalData();
  }, [fetchPortalData]);

  // ----- Calculations (junach logic) -----
  const paidPayments = useMemo(
    () => payments.filter((payment) => payment.status === "Paid"),
    [payments],
  );

  const pendingPayments = useMemo(
    () => payments.filter((payment) => payment.status !== "Paid"),
    [payments],
  );

  const overdueCount = useMemo(
    () => payments.filter((payment) => payment.status === "Overdue").length,
    [payments],
  );

  const totalPaid = useMemo(
    () =>
      paidPayments.reduce(
        (total, payment) => total + Number(payment.amount || 0),
        0,
      ),
    [paidPayments],
  );

  const outstanding = useMemo(
    () =>
      pendingPayments.reduce(
        (total, payment) => total + Number(payment.amount || 0),
        0,
      ),
    [pendingPayments],
  );

  const totalBilled = totalPaid + outstanding;
  const paidShare =
    totalBilled > 0 ? Math.round((totalPaid / totalBilled) * 100) : 0;

  const lastPaid = useMemo(
    () =>
      [...paidPayments].sort(
        (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
      )[0],
    [paidPayments],
  );

  const visiblePayments = useMemo(() => {
    const filtered = payments.filter((payment) => {
      if (filter === "Paid") return payment.status === "Paid";
      if (filter === "Pending") return payment.status !== "Paid";
      return true;
    });
    return [...filtered].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
    );
  }, [payments, filter]);

  const filterCounts: Record<PaymentFilter, number> = {
    All: payments.length,
    Paid: paidPayments.length,
    Pending: pendingPayments.length,
  };

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await fetchPortalData(true);
    } finally {
      setRefreshing(false);
    }
  }

  async function markAsPaid(payment: Payment) {
    const id = getPaymentId(payment);

    if (!id) {
      setActionError("Payment ID is missing.");
      return;
    }

    setPayingId(id);
    setActionError("");
    setActionSuccess("");

    try {
      await api.patch(`/rent-payments/${id}/pay`);
      await fetchPortalData(true);
      setActionSuccess("Payment marked as paid.");
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Payment could not be updated.",
      );
    } finally {
      setPayingId(null);
    }
  }

  const initial = (tenant?.name?.charAt(0) || "T").toUpperCase();

  // ---------------------------------------------------------------------------
  // Shell: sidebar + mobile tab bar
  // ---------------------------------------------------------------------------
  const shell = (content: ReactNode) => (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <style>{STYLES}</style>

      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col bg-slate-950 text-white lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-white/10 px-5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-emerald-500 text-white shadow-md shadow-teal-600/25">
            <Home className="h-[18px] w-[18px]" />
          </span>
          <div className="leading-tight">
            <p className="text-sm font-semibold text-white">RentalHub</p>
            <p className="text-[11px] text-slate-500">Tenant portal</p>
          </div>
        </div>

        <nav className="flex-1 space-y-0.5 p-3" aria-label="Tenant navigation">
          <p className="px-3 pb-2 pt-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Menu
          </p>
          {NAV_ITEMS.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "bg-slate-900 text-white shadow-sm"
                    : "text-slate-400 hover:bg-white/[0.07] hover:text-white"
                }`}
              >
                <item.icon className="h-[18px] w-[18px]" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="m-3 flex items-center gap-3 rounded-xl border border-slate-200 p-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-teal-600 to-emerald-500 text-sm font-bold text-white">
            {initial}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-950">
              {tenant?.name ?? "Tenant"}
            </p>
            <p className="truncate text-xs text-slate-500">
              {tenant?.unit ?? "Tenant"}
            </p>
          </div>
        </div>
      </aside>

      <div className="pb-24 lg:pb-10 lg:pl-64">{content}</div>

      <nav
        className="fixed inset-x-0 bottom-0 z-50 border-t border-slate-200 bg-white/95 backdrop-blur-lg lg:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        aria-label="Tenant navigation"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {NAV_ITEMS.filter((item) => item.mobile).map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`relative flex flex-col items-center gap-1 py-2.5 text-[10px] font-semibold transition-colors ${
                  active
                    ? "text-teal-700"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                {active && (
                  <span className="absolute top-0 h-0.5 w-8 rounded-full bg-teal-600" />
                )}
                <item.icon className="h-5 w-5" />
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );

  // ----------------------------- LOADING -----------------------------
  if (loading && payments.length === 0) {
    return shell(
      <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        <Skeleton className="h-10 w-52 rounded-xl" />
        <Skeleton className="h-48 w-full rounded-3xl" />
        <Skeleton className="h-28 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-2xl" />
      </div>,
    );
  }

  return shell(
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
      <TenantPaymentForm
        tenantName={tenant?.name}
        propertyName={tenant?.propertyName}
        unit={tenant?.unit}
        defaultAmount={tenant?.monthlyRent}
      />
      {/* ============================ HEADER ============================ */}
      <header className="tp-rise flex items-center gap-3">
        <Link
          href="/tenant-dashboard"
          aria-label="Back to dashboard"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-xs transition-colors hover:bg-slate-50 lg:hidden"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>

        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <span className="hidden lg:inline">Tenant portal</span>
            <span className="hidden text-slate-300 lg:inline">/</span>
            <span>Payments</span>
          </p>
          <h1 className="truncate text-lg font-semibold tracking-tight text-slate-950 sm:text-2xl">
            Rent payments
          </h1>
        </div>

        <button
          type="button"
          aria-label="Refresh payments"
          onClick={() => void handleRefresh()}
          disabled={refreshing}
          className="ml-auto inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 shadow-xs transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RefreshCw
            className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
          />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </header>

      {/* ============================ ALERTS ============================ */}
      {actionError && (
        <div className="tp-rise flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span className="flex-1">{actionError}</span>
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => setActionError("")}
            className="cursor-pointer rounded-md p-1 text-rose-500 hover:bg-rose-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {actionSuccess && (
        <div className="tp-rise flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span className="flex-1">{actionSuccess}</span>
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => setActionSuccess("")}
            className="cursor-pointer rounded-md p-1 text-emerald-600 hover:bg-emerald-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* ======================= OUTSTANDING HERO ======================= */}
      <section
        className="tp-rise relative isolate overflow-hidden rounded-3xl bg-slate-950 p-5 text-white shadow-2xl shadow-slate-900/20 sm:p-7"
        style={delay(60)}
      >
        <div className="pointer-events-none absolute -left-20 -top-24 -z-10 h-72 w-72 rounded-full bg-teal-500/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 right-10 -z-10 h-72 w-72 rounded-full bg-emerald-500/20 blur-3xl" />
        <div className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[size:32px_32px] [mask-image:radial-gradient(ellipse_at_top_right,black_20%,transparent_70%)]" />

        <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr] lg:items-end">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-teal-100 ring-1 ring-inset ring-white/15">
                <Wallet className="h-3.5 w-3.5" />
                Outstanding balance
              </span>
              {pendingPayments.length > 0 ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-400/15 px-2.5 py-1 text-xs font-semibold text-orange-200 ring-1 ring-inset ring-orange-300/30">
                  <span className="h-1.5 w-1.5 rounded-full bg-orange-400" />
                  {pendingPayments.length} pending
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/15 px-2.5 py-1 text-xs font-semibold text-emerald-200 ring-1 ring-inset ring-emerald-300/30">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  All paid
                </span>
              )}
            </div>

            <p className="mt-4 text-4xl font-semibold tabular-nums tracking-tight sm:text-5xl">
              {formatCurrency(outstanding)}
            </p>
            <p className="mt-2 text-sm text-slate-300">
              {pendingPayments.length > 0
                ? `${pendingPayments.length} payment${pendingPayments.length > 1 ? "s" : ""} waiting to be cleared`
                : "You have no outstanding payments. Great job!"}
            </p>
          </div>

          {/* Paid progress */}
          <div className="rounded-2xl bg-white/[0.06] p-4 ring-1 ring-inset ring-white/10 sm:p-5">
            <div className="flex items-end justify-between">
              <div>
                <p className="text-xs text-slate-400">Paid so far</p>
                <p className="mt-0.5 text-xl font-semibold tabular-nums">
                  {formatCurrency(totalPaid)}
                </p>
              </div>
              <p className="text-2xl font-semibold tabular-nums text-teal-300">
                {paidShare}%
              </p>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
              <div
                className="tp-fill h-full rounded-full bg-gradient-to-r from-teal-400 to-emerald-300"
                style={{ width: `${paidShare}%` }}
              />
            </div>
            <p className="mt-2.5 text-xs text-slate-400">
              {lastPaid
                ? `Last payment on ${formatDate(lastPaid.date)} · ${formatCurrency(Number(lastPaid.amount || 0))}`
                : "No payments recorded yet"}
            </p>
          </div>
        </div>
      </section>

      {/* ============================ KPI STRIP ============================ */}
      <section
        className="tp-rise overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_4px_16px_-8px_rgba(15,23,42,0.08)]"
        style={delay(120)}
      >
        <div className="grid grid-cols-2 lg:grid-cols-4 [&>*]:border-slate-100 max-lg:[&>*:nth-child(-n+2)]:border-b [&>*:nth-child(odd)]:border-r lg:[&>*:not(:last-child)]:border-r">
          <KpiCell
            label="Paid amount"
            value={formatCurrency(totalPaid)}
            icon={CheckCircle2}
            tone="bg-emerald-50 text-emerald-600"
          >
            {paidPayments.length} paid{" "}
            {paidPayments.length === 1 ? "record" : "records"}
          </KpiCell>
          <KpiCell
            label="Pending"
            value={String(pendingPayments.length)}
            icon={Clock}
            tone={
              pendingPayments.length > 0
                ? "bg-orange-50 text-orange-500"
                : "bg-slate-100 text-slate-500"
            }
            valueClass={
              pendingPayments.length > 0 ? "text-orange-600" : "text-slate-950"
            }
          >
            {formatCurrency(outstanding)} due
          </KpiCell>
          <KpiCell
            label="Overdue"
            value={String(overdueCount)}
            icon={AlertCircle}
            tone={
              overdueCount > 0
                ? "bg-rose-50 text-rose-600"
                : "bg-slate-100 text-slate-500"
            }
            valueClass={overdueCount > 0 ? "text-rose-600" : "text-slate-950"}
          >
            {overdueCount > 0 ? (
              <span className="font-medium text-rose-600">
                Pay as soon as possible
              </span>
            ) : (
              "Nothing overdue"
            )}
          </KpiCell>
          <KpiCell
            label="Total records"
            value={String(payments.length)}
            icon={ReceiptText}
            tone="bg-sky-50 text-sky-600"
          >
            All rent payments
          </KpiCell>
        </div>
      </section>

      {/* ========================= PAYMENT HISTORY ========================= */}
      <section
        className="tp-rise rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_4px_16px_-8px_rgba(15,23,42,0.08)]"
        style={delay(180)}
      >
        <div className="flex flex-col gap-4 px-5 pt-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-[15px] font-semibold tracking-tight text-slate-950">
              Payment history
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {tenant?.name
                ? `Payments for ${tenant.name}`
                : "Your rent payment records"}
            </p>
          </div>

          <div
            className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1"
            role="tablist"
            aria-label="Filter payments"
          >
            {(["All", "Paid", "Pending"] as PaymentFilter[]).map((item) => (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={filter === item}
                onClick={() => setFilter(item)}
                className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                  filter === item
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {item}
                <span
                  className={`rounded-full px-1.5 text-[10px] tabular-nums ${
                    filter === item
                      ? "bg-slate-900 text-white"
                      : "bg-slate-200 text-slate-600"
                  }`}
                >
                  {filterCounts[item]}
                </span>
              </button>
            ))}
          </div>
        </div>

        {visiblePayments.length > 0 ? (
          <>
            {/* ----- Mobile: cards ----- */}
            <ul className="mt-4 divide-y divide-slate-100 border-t border-slate-100 md:hidden">
              {visiblePayments.map((payment) => {
                const id = getPaymentId(payment);
                const isPaying = payingId === id;
                const style = statusStyle(payment.status);
                return (
                  <li
                    key={id ?? `${payment.receiptNo}-${payment.date}`}
                    className="px-5 py-4"
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${style.icon}`}
                      >
                        {payment.status === "Paid" ? (
                          <CheckCircle2 className="h-5 w-5" />
                        ) : (
                          <Clock className="h-5 w-5" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="truncate text-sm font-semibold text-slate-950">
                            {formatMonth(payment.date)}
                          </p>
                          <p className="shrink-0 text-sm font-semibold tabular-nums text-slate-950">
                            {formatCurrency(Number(payment.amount || 0))}
                          </p>
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-2">
                          <p className="truncate text-xs text-slate-500">
                            {payment.receiptNo || "Rent payment"} ·{" "}
                            {formatDate(payment.date)}
                          </p>
                          <StatusChip status={payment.status} />
                        </div>
                        <p className="mt-1 truncate text-[11px] text-slate-400">
                          {payment.paymentMethod}
                          {payment.reference ? ` · ${payment.reference}` : ""}
                        </p>
                      </div>
                    </div>

                    {payment.status !== "Paid" && (
                      <Button
                        disabled={isPaying}
                        onClick={() => void markAsPaid(payment)}
                        className="mt-3 h-10 w-full rounded-xl bg-slate-900 font-semibold text-white hover:bg-slate-800"
                      >
                        {isPaying ? (
                          <Loader2 className="animate-spin" />
                        ) : (
                          <CheckCircle2 />
                        )}
                        {isPaying ? "Updating..." : "Mark as paid"}
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>

            {/* ----- Desktop: table ----- */}
            <div className="mt-4 hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-y border-slate-100 bg-slate-50/70 text-[11px] font-medium text-slate-500">
                  <tr>
                    <th className="py-2.5 pl-5 pr-3 font-medium">Payment</th>
                    <th className="px-3 py-2.5 font-medium">Date</th>
                    <th className="px-3 py-2.5 font-medium">Method</th>
                    <th className="px-3 py-2.5 text-right font-medium">
                      Amount
                    </th>
                    <th className="px-3 py-2.5 font-medium">Status</th>
                    <th className="py-2.5 pl-3 pr-5 text-right font-medium">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visiblePayments.map((payment) => {
                    const id = getPaymentId(payment);
                    const isPaying = payingId === id;
                    const style = statusStyle(payment.status);
                    return (
                      <tr
                        key={id ?? `${payment.receiptNo}-${payment.date}`}
                        className="transition-colors hover:bg-slate-50/70"
                      >
                        <td className="py-3.5 pl-5 pr-3">
                          <div className="flex items-center gap-3">
                            <span
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${style.icon}`}
                            >
                              {payment.status === "Paid" ? (
                                <CheckCircle2 className="h-4 w-4" />
                              ) : (
                                <Clock className="h-4 w-4" />
                              )}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-medium text-slate-950">
                                {formatMonth(payment.date)}
                              </p>
                              <p className="truncate text-xs text-slate-500">
                                {payment.receiptNo || "Rent payment"} ·{" "}
                                {payment.propertyName} · {payment.unit}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3.5 text-slate-600">
                          {formatDate(payment.date)}
                        </td>
                        <td className="px-3 py-3.5">
                          <p className="text-slate-700">
                            {payment.paymentMethod}
                          </p>
                          {payment.reference && (
                            <p className="text-xs text-slate-400">
                              {payment.reference}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-3.5 text-right font-semibold tabular-nums text-slate-950">
                          {formatCurrency(Number(payment.amount || 0))}
                        </td>
                        <td className="px-3 py-3.5">
                          <StatusChip status={payment.status} />
                        </td>
                        <td className="py-3.5 pl-3 pr-5 text-right">
                          {payment.status !== "Paid" ? (
                            <Button
                              size="sm"
                              disabled={isPaying}
                              onClick={() => void markAsPaid(payment)}
                              className="h-8 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800"
                            >
                              {isPaying ? (
                                <Loader2 className="animate-spin" />
                              ) : null}
                              {isPaying ? "Updating..." : "Mark as paid"}
                            </Button>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="p-5">
            <div className="flex flex-col items-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-5 py-12 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white shadow-xs ring-1 ring-slate-200">
                <ReceiptText className="h-5 w-5 text-slate-400" />
              </span>
              <h3 className="mt-3 text-sm font-semibold text-slate-800">
                No payments found
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                No payment records match the selected filter.
              </p>
              {filter !== "All" && (
                <button
                  type="button"
                  onClick={() => setFilter("All")}
                  className="mt-3 cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Show all payments
                </button>
              )}
            </div>
          </div>
        )}
      </section>
    </div>,
  );
}
