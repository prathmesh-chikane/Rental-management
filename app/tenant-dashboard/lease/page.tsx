"use client";

// =============================================================================
// Tenant Lease Details (redesign) - RentalHub
// One "agreement sheet" instead of many cards. The main visual is a month strip:
// one bar per month of the lease, filled up to today.
// Data: lease from useTenantPortalStore, falling back to the tenant / property
// records. `now` is set in an effect. Print and the lease document link work.
// Sidebar, top bar and buttons are hidden when printing.
// =============================================================================

import {
  useEffect,
  useMemo,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertCircle,
  Bell,
  CalendarClock,
  Check,
  ChevronRight,
  CreditCard,
  FileText,
  Hash,
  Home,
  LayoutDashboard,
  Printer,
  RefreshCw,
  UserRound,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useTenantPortalStore } from "@/lib/stores/useTenantPortalStore";

// ----------------------------------------------------------------------------
// Types
// ----------------------------------------------------------------------------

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
  status?: LeaseStatus;
  documentUrl?: string;
  terms?: string;
};

type Segment = { fill: number; label: string };
type TimelineEvent = { key: string; label: string; date: Date; note: string };

const DAY_MS = 86_400_000;

// ----------------------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------------------

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value || 0);

// "YYYY-MM-DD" is read as a local date (no timezone shift).
function parseLocalDate(value?: string) {
  if (!value) return null;
  const plain = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const date = plain
    ? new Date(Number(plain[1]), Number(plain[2]) - 1, Number(plain[3]))
    : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDate(value?: string | Date) {
  if (!value) return "Not available";
  const date = value instanceof Date ? value : parseLocalDate(value);
  if (!date) return String(value);
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

const startOfDay = (time: number) => {
  const d = new Date(time);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

// "in 12 days", "today", "3 days ago"
function relativeDay(date: Date, now: number) {
  const days = Math.round(
    (startOfDay(date.getTime()) - startOfDay(now)) / DAY_MS,
  );
  if (days === 0) return "today";
  const n = Math.abs(days);
  const unit = n === 1 ? "day" : "days";
  return days > 0 ? `in ${n} ${unit}` : `${n} ${unit} ago`;
}

// Next rent date counted from "now".
function nextRentDate(now: number, dueDay: number) {
  const today = new Date(now);
  const year = today.getFullYear();
  const month = today.getMonth();
  const clamp = (y: number, m: number) =>
    Math.min(dueDay, new Date(y, m + 1, 0).getDate());

  const thisMonth = new Date(year, month, clamp(year, month));
  if (startOfDay(thisMonth.getTime()) >= startOfDay(now)) return thisMonth;
  const next = new Date(year, month + 1, 1);
  return new Date(
    next.getFullYear(),
    next.getMonth(),
    clamp(next.getFullYear(), next.getMonth()),
  );
}

// 1 -> "1st", 2 -> "2nd", 5 -> "5th"
const ORDINAL_SUFFIX: Record<number, string> = { 1: "st", 2: "nd", 3: "rd" };

function ordinal(day: number) {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${day}th`;
  return `${day}${ORDINAL_SUFFIX[day % 10] ?? "th"}`;
}

// Only allow http(s) links coming from the API
function safeUrl(url?: string) {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:"
      ? parsed.href
      : null;
  } catch {
    return null;
  }
}

// First value that is not undefined / null / "".
function pick(...values: unknown[]): unknown {
  for (const v of values) {
    if (v !== undefined && v !== null && v !== "") return v;
  }
  return undefined;
}

// First value that is a number greater than 0 (a 0 from one source must not
// block a real value from the next source).
function pickPositive(...values: unknown[]): number {
  for (const v of values) {
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return 0;
}

const LEASE_STATUSES: LeaseStatus[] = ["Active", "Expiring Soon", "Expired"];

/* eslint-disable @typescript-eslint/no-explicit-any */
// Builds the lease shown on this page from the lease record first, then falls
// back to the tenant / property records, and accepts alternative field names.
function buildLease(
  rawLease: unknown,
  tenant: unknown,
  property: unknown,
): LeaseRecord | null {
  const l = (rawLease ?? null) as Record<string, any> | null;
  const t = (tenant ?? null) as Record<string, any> | null;
  const p = (property ?? null) as Record<string, any> | null;
  if (!l && !t) return null;

  const status = pick(l?.status);
  const documentUrl = pick(l?.documentUrl, l?.document_url, l?.fileUrl);
  const terms = pick(l?.terms);

  return {
    _id: l?._id,
    id: l?.id,
    // Display-only fallback built from the tenant id when the backend sends no number.
    leaseNumber: String(
      pick(l?.leaseNumber, l?.lease_number) ??
        (t?._id ? `LS-${String(t._id).slice(-6).toUpperCase()}` : ""),
    ),
    tenantName: String(pick(l?.tenantName, t?.name) ?? ""),
    propertyName: String(pick(l?.propertyName, t?.propertyName, p?.name) ?? ""),
    unit: String(pick(l?.unit, t?.unit) ?? ""),
    startDate: String(
      pick(l?.startDate, l?.start_date, t?.leaseStartDate, t?.moveInDate) ?? "",
    ),
    endDate: String(pick(l?.endDate, l?.end_date, t?.leaseEndDate) ?? ""),
    monthlyRent: pickPositive(
      t?.monthlyRent,
      t?.rent,
      l?.monthlyRent,
      l?.rent,
      l?.monthly_rent,
      p?.rent,
      p?.monthlyRent,
    ),
    deposit: pickPositive(
      t?.securityDeposit,
      t?.deposit,
      l?.securityDeposit,
      l?.deposit,
    ),
    rentDueDay: pickPositive(l?.rentDueDay, l?.dueDay, t?.rentDueDay),
    status: LEASE_STATUSES.includes(status as LeaseStatus)
      ? (status as LeaseStatus)
      : undefined,
    documentUrl: documentUrl ? String(documentUrl) : undefined,
    terms: terms ? String(terms) : undefined,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

// One segment per month of the lease; `fill` is how much of that month has passed.
function buildSegments(startMs: number, endMs: number, now: number): Segment[] {
  const total = endMs - startMs;
  const count = Math.min(60, Math.max(1, Math.round(total / (30.44 * DAY_MS))));
  const step = total / count;
  return Array.from({ length: count }, (_, i) => {
    const s = startMs + i * step;
    const fill = Math.min(1, Math.max(0, (now - s) / step));
    return {
      fill,
      label: new Date(s).toLocaleDateString("en-IN", {
        month: "short",
        year: "numeric",
      }),
    };
  });
}

const TRACK = "#e2e8f0";

const STATUS_STYLE: Record<
  LeaseStatus,
  { pill: string; dot: string; fill: string }
> = {
  Active: {
    pill: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    dot: "bg-emerald-500",
    fill: "#4f46e5",
  },
  "Expiring Soon": {
    pill: "bg-amber-50 text-amber-800 ring-amber-200",
    dot: "bg-amber-500",
    fill: "#f59e0b",
  },
  Expired: {
    pill: "bg-rose-50 text-rose-700 ring-rose-200",
    dot: "bg-rose-500",
    fill: "#f43f5e",
  },
};

const statusStyle = (status: LeaseStatus) =>
  STATUS_STYLE[status] ?? STATUS_STYLE.Active;

const FOCUS =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600";
const PRINT_COLORS =
  "[-webkit-print-color-adjust:exact] [print-color-adjust:exact]";

// ----------------------------------------------------------------------------
// Navigation
// ----------------------------------------------------------------------------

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

// ----------------------------------------------------------------------------
// Small parts
// ----------------------------------------------------------------------------

function Figure(props: { label: string; value: string; hint: string }) {
  return (
    <div className="bg-white px-5 py-4 sm:px-8">
      <dt className="text-xs text-slate-500">{props.label}</dt>
      <dd className="mt-1 truncate text-xl font-semibold tabular-nums tracking-tight text-slate-900">
        {props.value}
      </dd>
      <p className="mt-0.5 text-xs text-slate-500">{props.hint}</p>
    </div>
  );
}

function DetailRow(props: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <dt className="shrink-0 text-sm text-slate-500">{props.label}</dt>
      <dd className="min-w-0 break-words text-right text-sm font-medium text-slate-900">
        {props.value}
      </dd>
    </div>
  );
}

function Notice(props: { tone: "amber" | "rose"; children: ReactNode }) {
  const styles =
    props.tone === "amber"
      ? "border-amber-200 bg-amber-50 text-amber-900"
      : "border-rose-200 bg-rose-50 text-rose-800";
  return (
    <div
      role="status"
      className={`flex items-center gap-3 rounded-lg border px-4 py-3 text-sm ${styles}`}
    >
      <AlertCircle className="h-4 w-4 shrink-0" />
      <span>{props.children}</span>
    </div>
  );
}

// ----------------------------------------------------------------------------
// Page
// ----------------------------------------------------------------------------

export default function LeasePage() {
  const pathname = usePathname();

  const tenant = useTenantPortalStore((state) => state.tenant);
  const property = useTenantPortalStore((state) => state.property);
  const rawLease = useTenantPortalStore((state) => state.lease);
  const loading = useTenantPortalStore((state) => state.loading);
  const fetchPortalData = useTenantPortalStore(
    (state) => state.fetchPortalData,
  );

  const lease = useMemo(
    () => buildLease(rawLease, tenant, property),
    [rawLease, tenant, property],
  );
  const [now, setNow] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setNow(Date.now()), 0);
    void fetchPortalData();
    return () => window.clearTimeout(timer);
  }, [fetchPortalData]);

  // ----- Lease calculations -----
  const leaseData = useMemo(() => {
    if (!lease || now === null) return null;

    const start = parseLocalDate(lease.startDate)?.getTime() ?? NaN;
    const end = parseLocalDate(lease.endDate)?.getTime() ?? NaN;

    const daysLeft = Number.isFinite(end)
      ? Math.max(0, Math.ceil((end - now) / DAY_MS))
      : 0;

    const hasDates =
      Number.isFinite(start) && Number.isFinite(end) && end > start;
    const hasEnd = Number.isFinite(end);
    const ended = hasEnd && end < now;

    const percentageLeft = hasDates
      ? Math.round(
          Math.min(100, Math.max(0, ((end - now) / (end - start)) * 100)),
        )
      : 100;

    const totalDays = hasDates ? Math.round((end - start) / DAY_MS) : 0;
    const segments = hasDates ? buildSegments(start, end, now) : [];

    return {
      daysLeft,
      percentageLeft,
      totalDays,
      hasDates,
      hasEnd,
      ended,
      segments,
    };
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
  // Shell
  // ---------------------------------------------------------------------------
  const shell = (content: ReactNode) => (
    <div className="min-h-screen bg-slate-50 text-slate-900 antialiased print:bg-white">
      {/* Sidebar (desktop) */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-slate-200 bg-white lg:flex print:hidden">
        <div className="flex h-14 items-center gap-2.5 border-b border-slate-200 px-5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <Home className="h-4 w-4" />
          </span>
          <div className="leading-tight">
            <p className="text-sm font-semibold">RentalHub</p>
            <p className="text-xs text-slate-500">Tenant portal</p>
          </div>
        </div>

        <nav className="flex-1 space-y-0.5 p-3" aria-label="Tenant navigation">
          {NAV_ITEMS.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${FOCUS} ${
                  active
                    ? "bg-indigo-50 text-indigo-700"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <item.icon
                  className={`h-4 w-4 ${active ? "text-indigo-600" : "text-slate-400"}`}
                />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 border-t border-slate-200 p-4">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-900 text-sm font-semibold text-white">
            {initial}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">
              {tenant?.name ?? "Tenant"}
            </p>
            <p className="truncate text-xs text-slate-500">
              {tenant?.unit ? `Unit ${tenant.unit}` : "Tenant"}
            </p>
          </div>
        </div>
      </aside>

      <div className="pb-24 lg:pb-10 lg:pl-60 print:p-0">{content}</div>

      {/* Tab bar (mobile) */}
      <nav
        className="fixed inset-x-0 bottom-0 z-50 border-t border-slate-200 bg-white/95 backdrop-blur lg:hidden print:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        aria-label="Tenant navigation"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {NAV_ITEMS.filter((i) => i.mobile).map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium ${FOCUS} ${
                  active ? "text-indigo-700" : "text-slate-500"
                }`}
              >
                <item.icon className="h-5 w-5" />
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );

  // ----------------------------- Loading -----------------------------
  if ((loading && !lease) || now === null) {
    return shell(
      <div className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        <Skeleton className="h-8 w-48 rounded-md" />
        <Skeleton className="h-[420px] rounded-2xl" />
      </div>,
    );
  }

  // ----------------------------- No lease -----------------------------
  if (!lease) {
    return shell(
      <div className="flex min-h-[70vh] items-center justify-center px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-xs">
          <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-100">
            <AlertCircle className="h-5 w-5 text-slate-500" />
          </span>
          <h1 className="mt-4 text-base font-semibold">No lease found</h1>
          <p className="mt-1.5 text-sm text-slate-500">
            We could not find a lease for your account. Load it again, or
            contact your landlord if you expected one.
          </p>
          <Button
            className="mt-6 h-10 w-full rounded-lg bg-indigo-600 font-medium text-white hover:bg-indigo-700"
            onClick={() => void handleRefresh()}
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
            Load again
          </Button>
        </div>
      </div>,
    );
  }

  // ------------------------------ Data ------------------------------
  const propertyName =
    lease.propertyName ||
    property?.name ||
    tenant?.propertyName ||
    "Not available";
  const unit = lease.unit || tenant?.unit || "Not available";

  const daysLeft = leaseData?.daysLeft ?? 0;
  const hasDates = leaseData?.hasDates ?? false;
  // Without valid start and end dates there is no progress to show (0%, not 100%).
  const percentLeft = hasDates ? (leaseData?.percentageLeft ?? 0) : 100;
  const percentDone = 100 - percentLeft;
  const totalDays = leaseData?.totalDays ?? 0;
  const dueDay = lease.rentDueDay || 5;
  const docUrl = safeUrl(lease.documentUrl);

  // Use the stored status, or work it out from the end date.
  const status: LeaseStatus =
    lease.status ??
    (leaseData?.ended
      ? "Expired"
      : leaseData?.hasEnd && daysLeft <= 60
        ? "Expiring Soon"
        : "Active");
  const style = statusStyle(status);
  const detailsMissing =
    !lease.startDate && !lease.endDate && !(lease.monthlyRent > 0);

  // Key dates: lease start, next rent due, lease end (oldest first).
  const startDate = parseLocalDate(lease.startDate);
  const endDate = parseLocalDate(lease.endDate);
  const nextRent = nextRentDate(now, dueDay);
  const events: TimelineEvent[] = [];
  if (startDate) {
    events.push({
      key: "start",
      label: "Lease starts",
      date: startDate,
      note: "Agreement begins",
    });
  }
  if (status !== "Expired" && (!endDate || nextRent <= endDate)) {
    events.push({
      key: "rent",
      label: "Next rent due",
      date: nextRent,
      note: `${formatCurrency(lease.monthlyRent)} for the month`,
    });
  }
  if (endDate) {
    events.push({
      key: "end",
      label: "Lease ends",
      date: endDate,
      note: "Agreement expires",
    });
  }
  events.sort((a, b) => a.date.getTime() - b.date.getTime());
  const firstUpcoming = events.findIndex(
    (ev) => startOfDay(ev.date.getTime()) > startOfDay(now),
  );

  const summary = hasDates
    ? `A ${totalDays}-day agreement for ${propertyName}, unit ${unit}. ${percentDone}% of it is complete.`
    : `${propertyName}, unit ${unit}.`;

  return shell(
    <>
      {/* Top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-6 lg:px-8 print:hidden">
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-1.5 text-sm"
        >
          <Link
            href="/tenant-dashboard"
            className={`text-slate-500 hover:text-slate-900 ${FOCUS}`}
          >
            Portal
          </Link>
          <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
          <span className="font-medium text-slate-900">Lease</span>
        </nav>

        <div className="ml-auto flex gap-2">
          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={refreshing}
            className={`inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS}`}
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className={`inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg bg-indigo-600 px-3 text-sm font-medium text-white hover:bg-indigo-700 ${FOCUS}`}
          >
            <Printer className="h-4 w-4" />
            <span className="hidden sm:inline">Print</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-4 px-4 py-6 sm:px-6 lg:px-8 print:max-w-none print:px-0">
        <h1 className="text-2xl font-semibold tracking-tight">Lease details</h1>

        {detailsMissing && (
          <Notice tone="amber">
            Your landlord has not added the lease details (rent and dates) yet.
            Contact them to update your lease.
          </Notice>
        )}
        {status === "Expiring Soon" && (
          <Notice tone="amber">
            Your lease ends in {daysLeft} {daysLeft === 1 ? "day" : "days"}.
            Contact your landlord if you want to renew it.
          </Notice>
        )}
        {status === "Expired" && (
          <Notice tone="rose">
            Your lease ended on {formatDate(lease.endDate)}. Contact your
            landlord about renewing it.
          </Notice>
        )}

        {/* The agreement sheet */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs print:shadow-none">
          {/* Time left + month strip */}
          <section className="px-5 pb-7 pt-6 sm:px-8 sm:pt-8 print:break-inside-avoid">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${style.pill}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
                {status}
              </span>
              <span className="inline-flex items-center gap-1 text-sm text-slate-500">
                <Hash className="h-3.5 w-3.5" />
                {lease.leaseNumber || "No lease number"}
              </span>
            </div>

            <p className="mt-5 flex flex-wrap items-baseline gap-x-3">
              {status === "Expired" ? (
                <span className="text-5xl font-semibold tracking-tight sm:text-6xl">
                  Lease ended
                </span>
              ) : (
                <>
                  <span className="text-6xl font-semibold tabular-nums tracking-tight sm:text-7xl">
                    {daysLeft}
                  </span>
                  <span className="text-lg text-slate-500">
                    {daysLeft === 1 ? "day" : "days"} left
                  </span>
                </>
              )}
            </p>
            <p className="mt-2 max-w-xl text-sm text-slate-600">{summary}</p>

            {leaseData && leaseData.segments.length > 0 && (
              <div className="mt-7">
                <div
                  role="progressbar"
                  aria-valuenow={percentDone}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Lease progress"
                  className="flex h-3 gap-0.5 sm:gap-1"
                >
                  {leaseData.segments.map((seg, i) => (
                    <span
                      key={i}
                      title={seg.label}
                      className={`h-full flex-1 rounded-[3px] ${PRINT_COLORS}`}
                      style={{
                        background: `linear-gradient(90deg, ${style.fill} ${seg.fill * 100}%, ${TRACK} ${seg.fill * 100}%)`,
                      }}
                    />
                  ))}
                </div>
                <div className="mt-3 flex items-start justify-between gap-4 text-sm">
                  <div>
                    <p className="text-xs text-slate-500">Starts</p>
                    <p className="font-medium text-slate-900">
                      {formatDate(lease.startDate)}
                    </p>
                  </div>
                  <p className="hidden self-center text-xs text-slate-500 sm:block">
                    Each bar is about one month
                  </p>
                  <div className="text-right">
                    <p className="text-xs text-slate-500">Ends</p>
                    <p className="font-medium text-slate-900">
                      {formatDate(lease.endDate)}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Key figures */}
          <dl className="grid grid-cols-2 gap-px border-t border-slate-200 bg-slate-200 lg:grid-cols-4 print:break-inside-avoid">
            <Figure
              label="Monthly rent"
              value={formatCurrency(lease.monthlyRent)}
              hint="Per month"
            />
            <Figure
              label="Security deposit"
              value={formatCurrency(lease.deposit)}
              hint="Paid once"
            />
            <Figure
              label="Rent due"
              value={ordinal(dueDay)}
              hint="Of every month"
            />
            <Figure
              label="Agreement term"
              value={totalDays ? `${totalDays} days` : "Not available"}
              hint={
                totalDays
                  ? `About ${Math.round(totalDays / 30.44)} months`
                  : "Dates not added"
              }
            />
          </dl>

          {/* Dates, terms, details */}
          <div className="grid gap-px border-t border-slate-200 bg-slate-200 lg:grid-cols-3">
            <div className="bg-white lg:col-span-2">
              <section className="px-5 py-6 sm:px-8 print:break-inside-avoid">
                <h2 className="text-base font-semibold tracking-tight">
                  Key dates
                </h2>

                {events.length > 0 ? (
                  <ol className="mt-5">
                    {events.map((ev, i) => {
                      const done =
                        startOfDay(ev.date.getTime()) <= startOfDay(now);
                      const isNext = i === firstUpcoming;
                      return (
                        <li
                          key={ev.key}
                          className="relative flex gap-4 pb-6 last:pb-0"
                        >
                          {i < events.length - 1 && (
                            <span
                              aria-hidden
                              className="absolute left-[15px] top-8 h-[calc(100%-2rem)] w-px bg-slate-200"
                            />
                          )}
                          <span
                            className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 ${
                              done
                                ? "border-indigo-600 bg-indigo-600 text-white"
                                : isNext
                                  ? "border-indigo-600 bg-white text-indigo-600"
                                  : "border-slate-200 bg-white text-slate-300"
                            }`}
                          >
                            {done ? (
                              <Check className="h-4 w-4" />
                            ) : (
                              <span className="h-2 w-2 rounded-full bg-current" />
                            )}
                          </span>
                          <div className="min-w-0 pt-0.5">
                            <p className="text-sm font-medium text-slate-900">
                              {ev.label}
                            </p>
                            <p className="text-sm text-slate-600">
                              {formatDate(ev.date)}, {relativeDay(ev.date, now)}
                            </p>
                            <p className="text-xs text-slate-500">{ev.note}</p>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                ) : (
                  <p className="mt-3 text-sm text-slate-500">
                    Lease dates have not been added yet.
                  </p>
                )}
              </section>

              <section className="border-t border-slate-200 px-5 py-6 sm:px-8">
                <h2 className="text-base font-semibold tracking-tight">
                  Lease terms
                </h2>
                {lease.terms ? (
                  <p className="mt-3 max-w-prose whitespace-pre-wrap text-sm leading-7 text-slate-700">
                    {lease.terms}
                  </p>
                ) : (
                  <p className="mt-3 max-w-prose text-sm text-slate-500">
                    No extra terms. Your landlord has not added any conditions
                    beyond the standard agreement.
                  </p>
                )}
              </section>
            </div>

            <section className="bg-white px-5 py-6 sm:px-8 lg:px-6 print:break-inside-avoid">
              <h2 className="text-base font-semibold tracking-tight">
                Agreement details
              </h2>
              <dl className="mt-2 divide-y divide-slate-100">
                <DetailRow
                  label="Lease number"
                  value={lease.leaseNumber || "Not available"}
                />
                <DetailRow
                  label="Tenant"
                  value={lease.tenantName || tenant?.name || "Not available"}
                />
                <DetailRow label="Property" value={propertyName} />
                <DetailRow label="Unit" value={unit} />
                <DetailRow
                  label="Rent due"
                  value={`${ordinal(dueDay)} of each month`}
                />
              </dl>

              {docUrl ? (
                <button
                  type="button"
                  onClick={() =>
                    window.open(docUrl, "_blank", "noopener,noreferrer")
                  }
                  className={`mt-4 flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-800 hover:bg-slate-50 print:hidden ${FOCUS}`}
                >
                  <FileText className="h-4 w-4" />
                  View lease document
                </button>
              ) : (
                <p className="mt-4 text-xs text-slate-500">
                  Your landlord has not uploaded the lease document yet.
                </p>
              )}
            </section>
          </div>
        </div>
      </main>
    </>,
  );
}
