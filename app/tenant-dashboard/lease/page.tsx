"use client";
// हे Next.js App Router पेज आहे: संबंधित URL वर UI दाखवते आणि API मधून डेटा आणते.

// =============================================================================
// Tenant Lease Details — SaaS UI (RentalHub)
//
// Logic junach: useTenantPortalStore madhun lease, `now` effect madhun,
// daysLeft / percentageLeft calculation, Print aani lease document.
// Fakt UI navin aahe. Print kartana sidebar / buttons lapvle jatat.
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
  Building2,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  Hash,
  Home,
  IndianRupee,
  LayoutDashboard,
  Printer,
  RefreshCw,
  ShieldCheck,
  UserRound,
  Wallet,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useTenantPortalStore } from "@/lib/stores/useTenantPortalStore";

// =============================================================================
// 1. TYPES
// =============================================================================

type LeaseStatus = "Active" | "Expiring Soon" | "Expired";
type IconType = ComponentType<{ className?: string }>;

type LeaseRecord = {
  _id?: string;
  id?: string;
  leaseNumber: string;
  tenantName: string;
  propertyName: string;
  unit: string;
  startDate: string;
  endDate: string;
  monthlyRent: number;
  deposit: number;
  rentDueDay: number;
  status: LeaseStatus;
  documentUrl?: string;
  terms?: string;
};

const DAY_MS = 86_400_000;

// =============================================================================
// 2. HELPERS
// =============================================================================

function formatCurrency(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value || 0);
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

// 1 -> "1st", 2 -> "2nd", 5 -> "5th"
function ordinal(day: number) {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${day}th`;
  const suffix = { 1: "st", 2: "nd", 3: "rd" }[day % 10] ?? "th";
  return `${day}${suffix}`;
}

const STATUS_STYLE: Record<
  LeaseStatus,
  { hero: string; dot: string; bar: string }
> = {
  Active: {
    hero: "bg-emerald-400/15 text-emerald-200 ring-emerald-300/30",
    dot: "bg-emerald-400",
    bar: "from-teal-400 to-emerald-300",
  },
  "Expiring Soon": {
    hero: "bg-amber-400/15 text-amber-200 ring-amber-300/30",
    dot: "bg-amber-400",
    bar: "from-amber-400 to-orange-300",
  },
  Expired: {
    hero: "bg-rose-400/15 text-rose-200 ring-rose-300/30",
    dot: "bg-rose-400",
    bar: "from-rose-400 to-rose-300",
  },
};

function statusStyle(status: LeaseStatus) {
  return STATUS_STYLE[status] ?? STATUS_STYLE.Active;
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
@media print {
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
      <p className="truncate text-2xl font-semibold tabular-nums tracking-tight text-slate-950">
        {props.value}
      </p>
      <div className="min-h-[18px] truncate text-xs text-slate-500">
        {props.children}
      </div>
    </div>
  );
}

function Panel(props: {
  title: string;
  description?: string;
  icon: IconType;
  tone: string;
  className?: string;
  index?: number;
  children: ReactNode;
}) {
  return (
    <section
      className={`tp-rise rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_4px_16px_-8px_rgba(15,23,42,0.08)] print:break-inside-avoid print:shadow-none ${props.className ?? ""}`}
      style={delay(props.index ?? 0)}
    >
      <div className="flex items-center gap-3">
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${props.tone}`}
        >
          <props.icon className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold tracking-tight text-slate-950">
            {props.title}
          </h2>
          {props.description && (
            <p className="mt-0.5 text-xs text-slate-500">{props.description}</p>
          )}
        </div>
      </div>
      <div className="mt-5">{props.children}</div>
    </section>
  );
}

function DetailRow({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon: IconType;
}) {
  return (
    <div className="flex items-center gap-3 py-3">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
        <Icon className="h-4 w-4" />
      </span>
      <span className="flex-1 text-sm text-slate-500">{label}</span>
      <span className="text-right text-sm font-semibold text-slate-950">
        {value}
      </span>
    </div>
  );
}

// =============================================================================
// 6. PAGE
// =============================================================================

export default function LeasePage() {
  const pathname = usePathname();

  const tenant = useTenantPortalStore((state) => state.tenant);
  const property = useTenantPortalStore((state) => state.property);
  const rawLease = useTenantPortalStore((state) => state.lease);
  const loading = useTenantPortalStore((state) => state.loading);
  const fetchPortalData = useTenantPortalStore(
    (state) => state.fetchPortalData,
  );

  const lease = rawLease as LeaseRecord | null;
  const [now, setNow] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setNow(Date.now()), 0);
    void fetchPortalData();
    return () => window.clearTimeout(timer);
  }, [fetchPortalData]);

  // ----- Lease calculations (logic junach) -----
  const leaseData = useMemo(() => {
    if (!lease || now === null) return null;

    const start = new Date(lease.startDate).getTime();
    const end = new Date(lease.endDate).getTime();

    const daysLeft = Number.isFinite(end)
      ? Math.max(0, Math.ceil((end - now) / DAY_MS))
      : 0;

    const percentageLeft =
      Number.isFinite(start) && Number.isFinite(end) && end > start
        ? Math.round(
            Math.min(100, Math.max(0, ((end - now) / (end - start)) * 100)),
          )
        : 0;

    const totalDays =
      Number.isFinite(start) && Number.isFinite(end) && end > start
        ? Math.round((end - start) / DAY_MS)
        : 0;

    return { daysLeft, percentageLeft, totalDays };
  }, [lease, now]);

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await fetchPortalData(true);
    } finally {
      setRefreshing(false);
    }
  }

  const initial = (tenant?.name?.charAt(0) || "T").toUpperCase();

  // ---------------------------------------------------------------------------
  // Shell: sidebar + mobile tab bar (print madhe lapvle jatat)
  // ---------------------------------------------------------------------------
  const shell = (content: ReactNode) => (
    <div className="min-h-screen bg-slate-50 text-slate-900 print:bg-white">
      <style>{STYLES}</style>

      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col bg-slate-950 text-white lg:flex print:!hidden">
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

      <div className="pb-24 lg:pb-10 lg:pl-64 print:p-0">{content}</div>

      <nav
        className="fixed inset-x-0 bottom-0 z-50 border-t border-slate-200 bg-white/95 backdrop-blur-lg lg:hidden print:hidden"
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
  if ((loading && !lease) || now === null) {
    return shell(
      <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        <Skeleton className="h-10 w-52 rounded-xl" />
        <Skeleton className="h-64 w-full rounded-3xl" />
        <Skeleton className="h-28 w-full rounded-2xl" />
        <div className="grid gap-5 lg:grid-cols-2">
          <Skeleton className="h-64 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      </div>,
    );
  }

  // ----------------------------- NO LEASE -----------------------------
  if (!lease) {
    return shell(
      <div className="flex min-h-[70vh] items-center justify-center px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50">
            <AlertCircle className="h-6 w-6 text-rose-500" />
          </div>
          <h1 className="mt-4 text-base font-semibold text-slate-950">
            Lease unavailable
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            No lease record was found for your account.
          </p>
          <Button
            className="mt-6 h-10 w-full rounded-xl bg-slate-900 text-white hover:bg-slate-800"
            onClick={() => void handleRefresh()}
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
            Retry
          </Button>
        </div>
      </div>,
    );
  }

  // ----------------------------- DATA -----------------------------
  const propertyName =
    lease.propertyName ||
    property?.name ||
    tenant?.propertyName ||
    "Not available";
  const unit = lease.unit || tenant?.unit || "Not available";

  const daysLeft = leaseData?.daysLeft ?? 0;
  const percentLeft = leaseData?.percentageLeft ?? 0;
  const percentDone = 100 - percentLeft;
  const dueDay = lease.rentDueDay || 5;
  const style = statusStyle(lease.status);

  return shell(
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-5 sm:px-6 lg:px-8 lg:py-8 print:max-w-none print:px-0">
      {/* ============================ HEADER ============================ */}
      <header className="tp-rise flex items-center gap-3">
        <Link
          href="/tenant-dashboard"
          aria-label="Back to dashboard"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-xs transition-colors hover:bg-slate-50 lg:hidden print:hidden"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>

        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <span className="hidden lg:inline">Tenant portal</span>
            <span className="hidden text-slate-300 lg:inline">/</span>
            <span>Lease</span>
          </p>
          <h1 className="truncate text-lg font-semibold tracking-tight text-slate-950 sm:text-2xl">
            Lease details
          </h1>
        </div>

        <div className="ml-auto flex gap-2 print:hidden">
          <button
            type="button"
            aria-label="Refresh lease"
            onClick={() => void handleRefresh()}
            disabled={refreshing}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 shadow-xs transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl bg-slate-900 px-3.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-slate-800"
          >
            <Printer className="h-4 w-4" />
            <span className="hidden sm:inline">Print</span>
          </button>
        </div>
      </header>

      {/* ============================ HERO ============================ */}
      <section
        className="tp-rise relative isolate overflow-hidden rounded-3xl bg-slate-950 p-5 text-white shadow-2xl shadow-slate-900/20 sm:p-7 print:shadow-none"
        style={delay(60)}
      >
        <div className="pointer-events-none absolute -left-20 -top-24 -z-10 h-72 w-72 rounded-full bg-teal-500/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 right-10 -z-10 h-72 w-72 rounded-full bg-emerald-500/20 blur-3xl" />
        <div className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[size:32px_32px] [mask-image:radial-gradient(ellipse_at_top_right,black_20%,transparent_70%)]" />

        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-teal-100 ring-1 ring-inset ring-white/15">
                <ShieldCheck className="h-3.5 w-3.5" />
                Current lease
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${style.hero}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
                {lease.status}
              </span>
            </div>

            <h2 className="mt-4 text-2xl font-semibold tracking-tight sm:text-3xl">
              {propertyName}
            </h2>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <Building2 className="h-4 w-4 text-teal-300" />
                {unit}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Hash className="h-4 w-4 text-teal-300" />
                {lease.leaseNumber || "Not available"}
              </span>
            </div>
          </div>

          <div className="shrink-0 rounded-2xl bg-white/[0.06] px-5 py-4 text-left ring-1 ring-inset ring-white/10 sm:text-right">
            <p className="text-4xl font-semibold tabular-nums leading-none tracking-tight">
              {daysLeft}
            </p>
            <p className="mt-1.5 text-xs text-slate-400">days remaining</p>
          </div>
        </div>

        {/* Timeline */}
        <div className="mt-7">
          <div className="flex items-end justify-between text-xs">
            <div>
              <p className="text-slate-400">Start</p>
              <p className="font-semibold">{formatDate(lease.startDate)}</p>
            </div>
            <div className="text-right">
              <p className="text-slate-400">End</p>
              <p className="font-semibold">{formatDate(lease.endDate)}</p>
            </div>
          </div>

          <div className="relative mt-4 h-2.5 rounded-full bg-white/10">
            <div
              className={`tp-fill h-full rounded-full bg-gradient-to-r ${style.bar}`}
              style={{ width: `${percentDone}%` }}
            />
            <div
              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${Math.min(98, Math.max(2, percentDone))}%` }}
            >
              <span className="block h-4 w-4 rounded-full border-[3px] border-slate-950 bg-white shadow-md" />
              <span className="absolute left-1/2 top-6 -translate-x-1/2 whitespace-nowrap rounded-md bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-950">
                Today
              </span>
            </div>
          </div>
          <div className="h-6" />
        </div>
      </section>

      {/* ============================ KPI STRIP ============================ */}
      <section
        className="tp-rise overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_4px_16px_-8px_rgba(15,23,42,0.08)] print:shadow-none"
        style={delay(120)}
      >
        <div className="grid grid-cols-2 lg:grid-cols-4 [&>*]:border-slate-100 max-lg:[&>*:nth-child(-n+2)]:border-b [&>*:nth-child(odd)]:border-r lg:[&>*:not(:last-child)]:border-r">
          <KpiCell
            label="Monthly rent"
            value={formatCurrency(Number(lease.monthlyRent || 0))}
            icon={IndianRupee}
            tone="bg-teal-50 text-teal-700"
          >
            Per month
          </KpiCell>
          <KpiCell
            label="Security deposit"
            value={formatCurrency(Number(lease.deposit || 0))}
            icon={Wallet}
            tone="bg-violet-50 text-violet-600"
          >
            Refundable
          </KpiCell>
          <KpiCell
            label="Rent due"
            value={ordinal(dueDay)}
            icon={Clock}
            tone="bg-orange-50 text-orange-500"
          >
            Of every month
          </KpiCell>
          <KpiCell
            label="Completed"
            value={`${percentDone}%`}
            icon={CheckCircle2}
            tone="bg-emerald-50 text-emerald-600"
          >
            {percentLeft}% remaining
          </KpiCell>
        </div>
      </section>

      {/* ===================== PERIOD + AGREEMENT ===================== */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Panel
          index={180}
          title="Lease period"
          description="Agreement start and end date"
          icon={CalendarDays}
          tone="bg-teal-50 text-teal-700"
        >
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4">
              <p className="text-[11px] font-medium text-slate-500">
                Start date
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-950">
                {formatDate(lease.startDate)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4">
              <p className="text-[11px] font-medium text-slate-500">End date</p>
              <p className="mt-1 text-sm font-semibold text-slate-950">
                {formatDate(lease.endDate)}
              </p>
            </div>
          </div>

          <div className="mt-5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-500">Lease progress</span>
              <span className="font-semibold text-teal-700">
                {percentLeft}% remaining
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
              <div
                className="tp-fill h-full rounded-full bg-gradient-to-r from-teal-600 to-emerald-400"
                style={{ width: `${Math.max(2, percentDone)}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-slate-500">
              {leaseData?.totalDays
                ? `${leaseData.totalDays} day agreement · ${daysLeft} days left`
                : `${daysLeft} days left`}
            </p>
          </div>
        </Panel>

        <Panel
          index={240}
          title="Agreement details"
          description="Lease and rent information"
          icon={FileText}
          tone="bg-violet-50 text-violet-700"
        >
          <div className="-mt-2 divide-y divide-slate-100">
            <DetailRow
              label="Lease number"
              value={lease.leaseNumber || "Not available"}
              icon={Hash}
            />
            <DetailRow
              label="Tenant"
              value={lease.tenantName || tenant?.name || "Not available"}
              icon={UserRound}
            />
            <DetailRow
              label="Property · Unit"
              value={`${propertyName} · ${unit}`}
              icon={Building2}
            />
            <DetailRow
              label="Rent due day"
              value={`${ordinal(dueDay)} of month`}
              icon={Clock}
            />
          </div>

          {lease.documentUrl ? (
            <button
              type="button"
              onClick={() =>
                window.open(lease.documentUrl, "_blank", "noopener,noreferrer")
              }
              className="mt-4 flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-slate-900 text-sm font-semibold text-white transition-colors hover:bg-slate-800 print:hidden"
            >
              <FileText className="h-4 w-4" />
              View lease document
            </button>
          ) : (
            <p className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-3 text-center text-xs text-slate-500">
              Lease document has not been uploaded yet.
            </p>
          )}
        </Panel>
      </div>

      {/* ============================ TERMS ============================ */}
      <Panel
        index={300}
        title="Lease terms"
        description="Agreement conditions and notes"
        icon={ShieldCheck}
        tone="bg-sky-50 text-sky-700"
      >
        {lease.terms ? (
          <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4 sm:p-5">
            <p className="whitespace-pre-wrap text-sm leading-7 text-slate-700">
              {lease.terms}
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-8 text-center">
            <ShieldCheck className="h-8 w-8 text-slate-300" />
            <p className="mt-2 text-sm font-semibold text-slate-700">
              No additional terms
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              No additional lease terms are available.
            </p>
          </div>
        )}
      </Panel>
    </div>,
  );
}
