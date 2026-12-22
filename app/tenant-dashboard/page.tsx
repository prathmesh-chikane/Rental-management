"use client";

// =============================================================================
// Tenant Dashboard (Overview) - RentalHub
// Data: useTenantPortalStore - tenant, property, lease, payments, documents.
// Routes unchanged: /tenant-dashboard/...
// "Rent due" follows the same rules as the Payments page: unpaid records are
// Pending until their due date and Overdue after it; a payment the tenant has
// submitted (submittedByTenant) waits for the landlord to confirm.
// =============================================================================

import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertCircle,
  Bell,
  Building2,
  CalendarClock,
  ChevronRight,
  CreditCard,
  Download,
  FileText,
  Home,
  LayoutDashboard,
  MapPin,
  RefreshCw,
  ShieldCheck,
  UploadCloud,
  UserRound,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useTenantPortalStore } from "@/lib/stores/useTenantPortalStore";

type IconType = ComponentType<{ className?: string }>;

const DAY_MS = 86_400_000;

// Shape of the payment fields this page reads.
type PaymentLike = {
  status: string;
  amount: number;
  date: string;
  submittedByTenant?: boolean;
};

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

const formatMonth = (date: Date) =>
  date.toLocaleDateString("en-IN", { month: "long", year: "numeric" });

const formatLongDate = (date: Date) =>
  date.toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

function toTime(value?: string): number | null {
  if (!value) return null;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? null : time;
}

const startOfDay = (time: number) => {
  const d = new Date(time);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

// Next rent date counted from "now" when there is no unpaid record.
function getNextPaymentDate(now: number, dueDay = 5) {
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

function greetingFor(now: number) {
  const hour = new Date(now).getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

const CARD = "rounded-xl border border-slate-200 bg-white shadow-xs";
const FOCUS =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600";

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

function Stat(props: {
  label: string;
  value: string;
  hint: ReactNode;
  href: string;
  tone?: string;
}) {
  return (
    <Link
      href={props.href}
      className={`block px-5 py-4 transition-colors hover:bg-slate-50 ${FOCUS}`}
    >
      <dt className="text-xs font-medium text-slate-500">{props.label}</dt>
      <dd
        className={`mt-1 truncate text-xl font-semibold tabular-nums tracking-tight ${props.tone ?? "text-slate-900"}`}
      >
        {props.value}
      </dd>
      <p className="mt-0.5 truncate text-xs text-slate-500">{props.hint}</p>
    </Link>
  );
}

function SectionHeader(props: {
  title: string;
  description?: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-base font-semibold tracking-tight">
          {props.title}
        </h2>
        {props.description && (
          <p className="mt-0.5 text-sm text-slate-500">{props.description}</p>
        )}
      </div>
      {props.href && (
        <Link
          href={props.href}
          className={`inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 ${FOCUS}`}
        >
          {props.linkLabel ?? "View all"}
          <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
        </Link>
      )}
    </div>
  );
}

// ----------------------------------------------------------------------------
// Page
// ----------------------------------------------------------------------------

export default function TenantDashboardPage() {
  const pathname = usePathname();

  const tenant = useTenantPortalStore((state) => state.tenant);
  const property = useTenantPortalStore((state) => state.property);
  const payments = useTenantPortalStore((state) => state.payments);
  const lease = useTenantPortalStore((state) => state.lease);
  const documents = useTenantPortalStore((state) => state.documents);
  const loading = useTenantPortalStore((state) => state.loading);
  const error = useTenantPortalStore((state) => state.error);
  const fetchPortalData = useTenantPortalStore(
    (state) => state.fetchPortalData,
  );

  // "Now" is set in an effect (no Date.now() during render).
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setNow(Date.now()), 0);
    void fetchPortalData();
    return () => window.clearTimeout(timer);
  }, [fetchPortalData]);

  const firstName = tenant?.name?.trim().split(/\s+/)[0] ?? "Tenant";
  const initial = (tenant?.name?.charAt(0) || "T").toUpperCase();

  // ---------------------------------------------------------------------------
  // Shell
  // ---------------------------------------------------------------------------
  const shell = (content: ReactNode) => (
    <div className="min-h-screen bg-slate-50 text-slate-900 antialiased">
      <style>{`
        @keyframes dash-fill { from { transform: scaleX(0); } to { transform: scaleX(1); } }
        .dash-fill { transform-origin: left; animation: dash-fill 700ms cubic-bezier(.2,.8,.2,1) both; }
        @media (prefers-reduced-motion: reduce) { .dash-fill { animation: none; } }
      `}</style>

      {/* Sidebar (desktop) */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-slate-200 bg-white lg:flex">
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

        <Link
          href="/tenant-dashboard/profile"
          className={`flex items-center gap-3 border-t border-slate-200 p-4 hover:bg-slate-50 ${FOCUS}`}
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-900 text-sm font-semibold text-white">
            {initial}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">
              {tenant?.name ?? "Tenant"}
            </p>
            <p className="truncate text-xs text-slate-500">
              {tenant?.propertyName ?? lease?.propertyName ?? "Your profile"}
            </p>
          </div>
        </Link>
      </aside>

      <div className="pb-24 lg:pb-10 lg:pl-60">{content}</div>

      {/* Tab bar (mobile) */}
      <nav
        className="fixed inset-x-0 bottom-0 z-50 border-t border-slate-200 bg-white/95 backdrop-blur lg:hidden"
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
  if (loading || now === null) {
    return shell(
      <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        <Skeleton className="h-8 w-56 rounded-md" />
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-52 rounded-xl lg:col-span-2" />
          <Skeleton className="h-52 rounded-xl" />
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-64 rounded-xl lg:col-span-2" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
      </div>,
    );
  }

  // ------------------------------ Error ------------------------------
  if (error) {
    return shell(
      <div className="flex min-h-[70vh] items-center justify-center px-4">
        <div className={`${CARD} w-full max-w-md p-7 text-center`}>
          <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-rose-50">
            <AlertCircle className="h-5 w-5 text-rose-500" />
          </span>
          <h1 className="mt-4 text-base font-semibold">
            Dashboard could not load
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">{error}</p>
          <Button
            className="mt-6 h-10 w-full rounded-lg bg-indigo-600 font-medium text-white hover:bg-indigo-700"
            onClick={() => void fetchPortalData(true)}
          >
            <RefreshCw />
            Try again
          </Button>
        </div>
      </div>,
    );
  }

  // ------------------------------ Data ------------------------------
  const monthlyRent =
    lease?.monthlyRent ?? tenant?.monthlyRent ?? property?.rent ?? 0;

  const leaseEndDate = lease?.endDate ?? tenant?.leaseEndDate;
  const endTime = toTime(leaseEndDate);
  const startTime = toTime(lease?.startDate ?? tenant?.moveInDate);

  const daysLeft = endTime
    ? Math.max(0, Math.ceil((endTime - now) / DAY_MS))
    : 0;

  const percentLeft =
    startTime && endTime && endTime > startTime
      ? Math.round(
          Math.min(
            100,
            Math.max(0, ((endTime - now) / (endTime - startTime)) * 100),
          ),
        )
      : Math.round(Math.min(100, (daysLeft / 365) * 100));
  const percentDone = 100 - percentLeft;

  // Payments: paid / submitted (waiting for landlord) / still to pay
  const list = payments as unknown as PaymentLike[];
  const paidPayments = list.filter((p) => p.status === "Paid");
  const unpaid = list.filter((p) => p.status !== "Paid");
  const submittedPayments = unpaid.filter((p) => p.submittedByTenant);
  const toPay = unpaid
    .filter((p) => {
      if (p.submittedByTenant) return false;
      const paymentDate = parseLocalDate(p.date);
      return !(startTime && paymentDate && paymentDate < new Date(startTime));
    })
    .sort(
      (a, b) =>
        (parseLocalDate(a.date)?.getTime() ?? 0) -
        (parseLocalDate(b.date)?.getTime() ?? 0),
    );

  const daysUntil = (date: Date) =>
    Math.round((startOfDay(date.getTime()) - startOfDay(now)) / DAY_MS);

  const overdueCount = toPay.filter((p) => {
    const due = parseLocalDate(p.date);
    return p.status === "Overdue" || (due !== null && daysUntil(due) < 0);
  }).length;

  const nextUnpaid = toPay[0];
  const scheduledNextDue = getNextPaymentDate(now, lease?.rentDueDay);
  const leaseStartDate = parseLocalDate(lease?.startDate ?? tenant?.moveInDate);
  const dueDate =
    (nextUnpaid ? parseLocalDate(nextUnpaid.date) : null) ??
    (leaseStartDate && scheduledNextDue < leaseStartDate
      ? getNextPaymentDate(leaseStartDate.getTime() - DAY_MS, lease?.rentDueDay)
      : scheduledNextDue);
  const rentAmount = nextUnpaid ? Number(nextUnpaid.amount || 0) : monthlyRent;
  const daysToDue = daysUntil(dueDate);

  const rentStatus = nextUnpaid
    ? daysToDue < 0
      ? {
          label: `${Math.abs(daysToDue)} ${Math.abs(daysToDue) === 1 ? "day" : "days"} overdue`,
          cls: "border-rose-200 bg-rose-50 text-rose-700",
          dot: "bg-rose-500",
        }
      : {
          label:
            daysToDue === 0
              ? "Due today"
              : `Due in ${daysToDue} ${daysToDue === 1 ? "day" : "days"}`,
          cls: "border-amber-200 bg-amber-50 text-amber-700",
          dot: "bg-amber-500",
        }
    : submittedPayments.length > 0
      ? {
          label: "Submitted, waiting for confirmation",
          cls: "border-sky-200 bg-sky-50 text-sky-700",
          dot: "bg-sky-500",
        }
      : {
          label: "All paid",
          cls: "border-emerald-200 bg-emerald-50 text-emerald-700",
          dot: "bg-emerald-500",
        };

  const paidShare =
    list.length > 0 ? Math.round((paidPayments.length / list.length) * 100) : 0;

  const propertyName =
    property?.name ?? tenant?.propertyName ?? "Property unavailable";
  const propertyLocation = property?.location ?? "Location unavailable";
  const unit = tenant?.unit ?? lease?.unit ?? "Unit unavailable";
  const recentDocuments = documents.slice(0, 4);
  const leaseStatus = lease?.status ?? "Active";
  const dueDay = lease?.rentDueDay ?? 5;

  return shell(
    <>
      {/* Top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-6 lg:px-8">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white lg:hidden">
          <Home className="h-4 w-4" />
        </span>
        <p className="text-sm font-medium text-slate-900">Overview</p>

        <div className="ml-auto flex items-center gap-2">
          <Link
            href="/tenant-dashboard/notification"
            aria-label="Notifications"
            className={`relative flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 ${FOCUS}`}
          >
            <Bell className="h-4 w-4" />
            {toPay.length > 0 && (
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white" />
            )}
          </Link>
          <Link
            href="/tenant-dashboard/profile"
            aria-label="Profile"
            className={`flex h-9 w-9 items-center justify-center rounded-full bg-slate-900 text-sm font-semibold text-white lg:hidden ${FOCUS}`}
          >
            {initial}
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <div>
          <p className="text-sm text-slate-500">
            {formatLongDate(new Date(now))}
          </p>
          <h1 className="mt-0.5 text-2xl font-semibold tracking-tight">
            {greetingFor(now)}, {firstName}
          </h1>
        </div>

        {overdueCount > 0 && (
          <div
            role="status"
            className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span className="flex-1">
              You have {overdueCount} overdue{" "}
              {overdueCount === 1 ? "payment" : "payments"}. Please pay as soon
              as possible.
            </span>
            <Link
              href="/tenant-dashboard/payments"
              className={`font-medium underline underline-offset-2 ${FOCUS}`}
            >
              Go to payments
            </Link>
          </div>
        )}

        {/* Rent + stats */}
        <section className="grid gap-4 lg:grid-cols-3">
          <div className={`${CARD} p-5 sm:p-6 lg:col-span-2`}>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-medium text-slate-500">
                {nextUnpaid ? "Rent due" : "Next rent"} for{" "}
                {formatMonth(dueDate)}
              </p>
              <span
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium ${rentStatus.cls}`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${rentStatus.dot}`}
                />
                {rentStatus.label}
              </span>
            </div>

            <p className="mt-3 text-4xl font-semibold tabular-nums tracking-tight sm:text-5xl">
              {formatCurrency(rentAmount)}
            </p>
            <p className="mt-2 text-sm text-slate-500">
              {nextUnpaid
                ? `Pay by ${formatDate(dueDate)}.`
                : `Your next rent is due on ${formatDate(dueDate)}.`}
            </p>

            <div className="mt-5 flex flex-wrap gap-2.5">
              <Link
                href="/tenant-dashboard/payments"
                className={`inline-flex h-10 items-center gap-2 rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white hover:bg-indigo-700 ${FOCUS}`}
              >
                <CreditCard className="h-4 w-4" />
                Pay rent
              </Link>
              <Link
                href="/tenant-dashboard/documents"
                className={`inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50 ${FOCUS}`}
              >
                <UploadCloud className="h-4 w-4" />
                Upload proof
              </Link>
            </div>
          </div>

          <dl className="grid grid-cols-2 rounded-xl border border-slate-200 bg-white shadow-xs [&>*:nth-child(-n+2)]:border-b [&>*:nth-child(odd)]:border-r [&>*]:border-slate-200">
            <Stat
              label="Monthly rent"
              value={formatCurrency(monthlyRent)}
              hint={`Due on day ${dueDay}`}
              href="/tenant-dashboard/payments"
            />
            <Stat
              label="Paid"
              value={String(paidPayments.length)}
              hint={
                list.length > 0
                  ? `${paidShare}% of payments`
                  : "No payments yet"
              }
              href="/tenant-dashboard/payments"
            />
            <Stat
              label="To pay"
              value={String(toPay.length)}
              hint={
                toPay.length > 0
                  ? overdueCount > 0
                    ? `${overdueCount} overdue`
                    : "Needs your attention"
                  : submittedPayments.length > 0
                    ? `${submittedPayments.length} waiting for landlord`
                    : "All caught up"
              }
              tone={
                overdueCount > 0
                  ? "text-rose-600"
                  : toPay.length > 0
                    ? "text-amber-600"
                    : undefined
              }
              href="/tenant-dashboard/payments"
            />
            <Stat
              label="Lease ends in"
              value={`${daysLeft} days`}
              hint={formatDate(leaseEndDate)}
              href="/tenant-dashboard/lease"
            />
          </dl>
        </section>

        {/* Lease + property */}
        <div className="grid gap-4 lg:grid-cols-3">
          <section className={`${CARD} p-5 lg:col-span-2`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold tracking-tight">
                  Lease
                </h2>
                <p className="mt-0.5 text-sm text-slate-500">
                  {daysLeft} days remaining
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {leaseStatus}
              </span>
            </div>

            <div className="mt-5">
              <div
                className="h-2 rounded-full bg-slate-100"
                role="progressbar"
                aria-valuenow={percentDone}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Lease progress"
              >
                <div
                  className="dash-fill h-full rounded-full bg-indigo-600"
                  style={{ width: `${Math.max(2, percentDone)}%` }}
                />
              </div>
              <div className="mt-2 flex items-start justify-between text-xs">
                <div>
                  <p className="text-slate-500">Starts</p>
                  <p className="font-medium text-slate-900">
                    {formatDate(lease?.startDate)}
                  </p>
                </div>
                <p className="pt-3 text-slate-500">{percentDone}% completed</p>
                <div className="text-right">
                  <p className="text-slate-500">Ends</p>
                  <p className="font-medium text-slate-900">
                    {formatDate(leaseEndDate)}
                  </p>
                </div>
              </div>
            </div>

            <Link
              href="/tenant-dashboard/lease"
              className={`mt-5 inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 hover:bg-slate-50 ${FOCUS}`}
            >
              View lease details
              <ChevronRight className="h-4 w-4 text-slate-400" />
            </Link>
          </section>

          <section className={`${CARD} overflow-hidden`}>
            <div
              className="flex h-28 items-center justify-center bg-slate-100 bg-cover bg-center"
              style={
                property?.image
                  ? { backgroundImage: `url("${property.image}")` }
                  : undefined
              }
            >
              {!property?.image && (
                <Building2 className="h-9 w-9 text-slate-300" />
              )}
            </div>

            <div className="p-5">
              <h2 className="flex items-center gap-1.5 text-base  tracking-tight">
                <Building2 className="h-4 w-4 shrink-0 text-slate-600" />

                <span className="text-sm font-bold text-slate-700">
                  Property name:
                </span>

                <span>{propertyName}</span>
              </h2>
              <p className="mt-1 flex items-start gap-1.5 text-sm text-slate-500">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                <span className="text-sm text-slate-700 font-bold">
                  Location:
                </span>
                <span>{propertyLocation}</span>
              </p>

              <div className="mt-3 flex flex-wrap gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700">
                  Room no:
                  <Building2 className="h-3 w-3" />
                  {unit}
                </span>
                {property?.tags?.slice(0, 3).map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-600"
                  >
                    {tag}
                  </span>
                ))}
              </div>

              <div className="mt-4 flex items-center gap-3 border-t border-slate-100 pt-4">
                <ShieldCheck className="h-4 w-4 shrink-0 text-slate-400" />
                <div className="min-w-0">
                  <p className="text-xs text-slate-500">Property manager</p>
                  <p className="truncate text-sm font-medium">
                    {property?.managerName ?? "Not assigned"}
                  </p>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Documents + payment summary */}
        <div className="grid gap-4 lg:grid-cols-3">
          <section className={`${CARD} lg:col-span-2`}>
            <div className="px-5 pt-5">
              <SectionHeader
                title="Recent documents"
                description={`${documents.length} ${documents.length === 1 ? "document" : "documents"} available`}
                href="/tenant-dashboard/documents"
              />
            </div>

            {recentDocuments.length ? (
              <ul className="mt-4 divide-y divide-slate-100 border-t border-slate-100">
                {recentDocuments.map((document) => (
                  <li
                    key={`${document.title}-${document.fileUrl}`}
                    className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50"
                  >
                    <FileText className="h-5 w-5 shrink-0 text-slate-400" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {document.title}
                      </p>
                      <p className="text-xs text-slate-500">
                        {document.category ?? "Document"}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Download ${document.title}`}
                      onClick={() =>
                        window.open(
                          document.fileUrl,
                          "_blank",
                          "noopener,noreferrer",
                        )
                      }
                      className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 ${FOCUS}`}
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Download</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="flex flex-col items-center px-5 pb-8 pt-6 text-center">
                <FileText className="h-7 w-7 text-slate-300" />
                <p className="mt-2 text-sm font-medium text-slate-700">
                  No documents yet
                </p>
                <p className="mt-0.5 max-w-xs text-xs text-slate-500">
                  Your lease, receipts and ID proofs will appear here once they
                  are added.
                </p>
                <Link
                  href="/tenant-dashboard/documents"
                  className={`mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-sm font-medium text-white hover:bg-indigo-700 ${FOCUS}`}
                >
                  <UploadCloud className="h-4 w-4" />
                  Upload a document
                </Link>
              </div>
            )}
          </section>

          <section className={`${CARD} p-5`}>
            <SectionHeader
              title="Payment summary"
              description={`${list.length} ${list.length === 1 ? "payment" : "payments"} on record`}
              href="/tenant-dashboard/payments"
              linkLabel="History"
            />

            <div className="mt-5 flex items-end justify-between">
              <p className="text-3xl font-semibold tabular-nums tracking-tight">
                {paidShare}%
              </p>
              <p className="text-xs text-slate-500">paid</p>
            </div>

            <div
              className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"
              role="progressbar"
              aria-valuenow={paidShare}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Share of payments paid"
            >
              <div
                className="dash-fill h-full rounded-full bg-emerald-500"
                style={{ width: `${paidShare}%` }}
              />
            </div>

            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <dt className="flex items-center gap-2 text-slate-600">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  Paid
                </dt>
                <dd className="font-medium tabular-nums">
                  {paidPayments.length}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="flex items-center gap-2 text-slate-600">
                  <span className="h-2 w-2 rounded-full bg-sky-500" />
                  Submitted
                </dt>
                <dd className="font-medium tabular-nums">
                  {submittedPayments.length}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="flex items-center gap-2 text-slate-600">
                  <span className="h-2 w-2 rounded-full bg-amber-500" />
                  To pay
                </dt>
                <dd className="font-medium tabular-nums">{toPay.length}</dd>
              </div>
            </dl>

            <Link
              href="/tenant-dashboard/payments"
              className={`mt-5 flex h-10 items-center justify-center gap-2 rounded-lg bg-indigo-600 text-sm font-medium text-white hover:bg-indigo-700 ${FOCUS}`}
            >
              <CreditCard className="h-4 w-4" />
              {toPay.length > 0 ? "Pay pending rent" : "Go to payments"}
            </Link>
          </section>
        </div>
      </main>
    </>,
  );
}
