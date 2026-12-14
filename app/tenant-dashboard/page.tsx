"use client";
// हे Next.js App Router पेज आहे: संबंधित URL वर UI दाखवते आणि API मधून डेटा आणते.

// =============================================================================
// Tenant Dashboard — SaaS UI (RentalHub)
//
// Data: useTenantPortalStore (junach) — tenant, property, lease, payments,
// documents. Routes junech: /tenant-dashboard/...
// Desktop: davi sidebar. Mobile: varti header + khali tab bar.
// =============================================================================

import {
  useEffect,
  useState,
  type ComponentType,
  type CSSProperties,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowUpRight,
  Bell,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Clock,
  CreditCard,
  Download,
  FileText,
  Home,
  LayoutDashboard,
  MapPin,
  ReceiptText,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  UserRound,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useTenantPortalStore } from "@/lib/stores/useTenantPortalStore";

type IconType = ComponentType<{ className?: string }>;

const DAY_MS = 86_400_000;

// =============================================================================
// 1. HELPERS
// =============================================================================

function formatCurrency(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatDate(value?: string | Date) {
  if (!value) return "Not available";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatMonth(date: Date) {
  return date.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
}

function formatLongDate(date: Date) {
  return date.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  });
}

function toTime(value?: string): number | null {
  if (!value) return null;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? null : time;
}

// "now" pasun pudhchi rent tarikh (dueDay = mahinyacha kontya divshi)
function getNextPaymentDate(now: number, dueDay = 5) {
  const today = new Date(now);
  const year = today.getFullYear();
  const month = today.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const dueDate = new Date(
    year,
    month,
    Math.min(dueDay, daysInMonth),
    23,
    59,
    59,
  );

  if (dueDate < today) {
    const nextMonth = new Date(year, month + 1, 1);
    const nextDays = new Date(
      nextMonth.getFullYear(),
      nextMonth.getMonth() + 1,
      0,
    ).getDate();
    return new Date(
      nextMonth.getFullYear(),
      nextMonth.getMonth(),
      Math.min(dueDay, nextDays),
      23,
      59,
      59,
    );
  }
  return dueDate;
}

function greetingFor(now: number) {
  const hour = new Date(now).getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

// =============================================================================
// 2. ANIMATION CSS (explicit from/to, reduced-motion la band)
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
// 3. NAVIGATION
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
// 4. SMALL UI PARTS
// =============================================================================

function Panel(props: {
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
  bodyClassName?: string;
  index?: number;
  children: ReactNode;
}) {
  return (
    <section
      className={`tp-rise flex flex-col rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_4px_16px_-8px_rgba(15,23,42,0.08)] ${props.className ?? ""}`}
      style={delay(props.index ?? 0)}
    >
      <div className="flex items-start justify-between gap-3 px-5 pt-5">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold tracking-tight text-slate-950">
            {props.title}
          </h2>
          {props.description && (
            <p className="mt-0.5 text-xs text-slate-500">{props.description}</p>
          )}
        </div>
        {props.action}
      </div>
      <div className={props.bodyClassName ?? "flex-1 p-5"}>
        {props.children}
      </div>
    </section>
  );
}

function PanelLink({
  href,
  label = "View all",
}: {
  href: string;
  label?: string;
}) {
  return (
    <Link
      href={href}
      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50"
    >
      {label}
      <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
    </Link>
  );
}

function KpiCell(props: {
  label: string;
  value: string;
  icon: IconType;
  tone: string;
  href: string;
  valueClass?: string;
  children?: ReactNode;
}) {
  return (
    <Link
      href={props.href}
      className="group flex flex-col gap-2 p-4 transition-colors hover:bg-slate-50/80 sm:p-5"
    >
      <div className="flex items-center gap-2">
        <span
          className={`flex h-7 w-7 items-center justify-center rounded-lg ${props.tone}`}
        >
          <props.icon className="h-4 w-4" />
        </span>
        <span className="truncate text-xs font-medium text-slate-500">
          {props.label}
        </span>
        <ArrowUpRight className="ml-auto h-3.5 w-3.5 shrink-0 text-slate-300 opacity-0 transition-opacity group-hover:opacity-100" />
      </div>
      <p
        className={`truncate text-2xl font-semibold tabular-nums tracking-tight ${props.valueClass ?? "text-slate-950"}`}
      >
        {props.value}
      </p>
      <div className="min-h-[18px] truncate text-xs text-slate-500">
        {props.children}
      </div>
    </Link>
  );
}

// Property la photo nasel tar building che chitra
function BuildingPattern() {
  return (
    <svg
      viewBox="0 0 400 200"
      className="absolute inset-0 h-full w-full"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
    >
      <circle cx="330" cy="40" r="60" fill="#fff" opacity="0.08" />
      <rect
        x="40"
        y="90"
        width="70"
        height="110"
        rx="6"
        fill="#fff"
        opacity="0.1"
      />
      <rect
        x="125"
        y="40"
        width="120"
        height="160"
        rx="8"
        fill="#fff"
        opacity="0.16"
      />
      <rect
        x="260"
        y="80"
        width="100"
        height="120"
        rx="8"
        fill="#fff"
        opacity="0.1"
      />
      {Array.from({ length: 6 }).flatMap((_, r) =>
        Array.from({ length: 4 }).map((__, c) => (
          <rect
            key={`${r}-${c}`}
            x={140 + c * 26}
            y={58 + r * 22}
            width="14"
            height="11"
            rx="2"
            fill={(r + c) % 3 === 0 ? "#fde68a" : "#fff"}
            opacity={(r + c) % 3 === 0 ? 0.9 : 0.35}
          />
        )),
      )}
    </svg>
  );
}

// =============================================================================
// 5. PAGE
// =============================================================================

export default function TenantDashboardPage() {
  const router = useRouter();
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

  // "Aata" chi vel — effect madhun set hote (render madhe Date.now() nahi)
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setNow(Date.now()), 0);
    void fetchPortalData();
    return () => window.clearTimeout(timer);
  }, [fetchPortalData]);

  const firstName = tenant?.name?.trim().split(/\s+/)[0] ?? "Tenant";
  const initial = (tenant?.name?.charAt(0) || "T").toUpperCase();

  // ---------------------------------------------------------------------------
  // Shell: sidebar + mobile tab bar (loading / error madhe pan disto)
  // ---------------------------------------------------------------------------
  const shell = (content: ReactNode) => (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <style>{STYLES}</style>

      {/* ----- Desktop sidebar ----- */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col overflow-hidden bg-slate-950 text-white lg:flex">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-gradient-to-b from-teal-500/15 to-transparent" />
        <div className="relative flex h-16 items-center gap-2.5 border-b border-white/10 px-5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-teal-400 to-emerald-500 text-slate-950 shadow-lg shadow-teal-500/20">
            <Home className="h-[18px] w-[18px]" />
          </span>
          <div className="leading-tight">
            <p className="text-sm font-semibold text-white">RentalHub</p>
            <p className="text-[11px] text-slate-400">Tenant workspace</p>
          </div>
        </div>

        <nav
          className="relative flex-1 space-y-1 p-3"
          aria-label="Tenant navigation"
        >
          <p className="px-3 pb-2 pt-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">
            Menu
          </p>
          {NAV_ITEMS.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${active
                    ? "bg-white text-slate-950 shadow-lg shadow-black/20"
                    : "text-slate-400 hover:bg-white/[0.07] hover:text-white"
                  }`}
              >
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${active
                      ? "bg-teal-50 text-teal-700"
                      : "bg-white/[0.06] text-slate-400 group-hover:text-white"
                    }`}
                >
                  <item.icon className="h-[17px] w-[17px]" />
                </span>
                {item.label}
              </Link>
            );
          })}
        </nav>

        <Link
          href="/tenant-dashboard/profile"
          className="relative m-3 flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.06] p-3 transition-colors hover:bg-white/[0.1]"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-400 to-emerald-500 text-sm font-bold text-slate-950">
            {initial}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">
              {tenant?.name ?? "Tenant"}
            </p>
            <p className="truncate text-xs text-slate-400">
              {tenant?.propertyName ?? lease?.propertyName ?? "Tenant profile"}
            </p>
          </div>
          <ChevronRight className="ml-auto h-4 w-4 text-slate-500" />
        </Link>
      </aside>

      {/* ----- Main area ----- */}
      <div className="pb-24 lg:pb-10 lg:pl-64">{content}</div>

      {/* ----- Mobile bottom tab bar ----- */}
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
                className={`relative flex flex-col items-center gap-1 py-2.5 text-[10px] font-semibold transition-colors ${active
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
  if (loading || now === null) {
    return shell(
      <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-64 w-full rounded-3xl" />
        <Skeleton className="h-28 w-full rounded-2xl" />
        <div className="grid gap-5 lg:grid-cols-3">
          <Skeleton className="h-72 rounded-2xl lg:col-span-2" />
          <Skeleton className="h-72 rounded-2xl" />
        </div>
      </div>,
    );
  }

  // ----------------------------- ERROR -----------------------------
  if (error) {
    return shell(
      <div className="flex min-h-[70vh] items-center justify-center px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50">
            <AlertCircle className="h-6 w-6 text-rose-500" />
          </div>
          <h1 className="mt-4 text-base font-semibold text-slate-950">
            Dashboard load होऊ शकला नाही
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">{error}</p>
          <Button
            className="mt-6 h-10 w-full rounded-xl bg-slate-900 hover:bg-slate-800"
            onClick={() => void fetchPortalData(true)}
          >
            <RefreshCw />
            Retry
          </Button>
        </div>
      </div>,
    );
  }

  // ----------------------------- DATA -----------------------------
  const monthlyRent =
    lease?.monthlyRent ?? tenant?.monthlyRent ?? property?.rent ?? 0;

  const leaseEndDate = lease?.endDate ?? tenant?.leaseEndDate;
  const endTime = toTime(leaseEndDate);
  const startTime = toTime(lease?.startDate);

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

  const nextPaymentDate = getNextPaymentDate(now, lease?.rentDueDay);
  const daysToDue = Math.max(
    0,
    Math.ceil((nextPaymentDate.getTime() - now) / DAY_MS),
  );

  const propertyName =
    property?.name ?? tenant?.propertyName ?? "Property unavailable";
  const propertyLocation = property?.location ?? "Location unavailable";
  const unit = tenant?.unit ?? lease?.unit ?? "Unit unavailable";
  const recentDocuments = documents.slice(0, 4);

  const paidPayments = payments.filter((payment) => payment.status === "Paid");
  const pendingPayments = payments.filter(
    (payment) => payment.status !== "Paid",
  );
  const paidShare =
    payments.length > 0
      ? Math.round((paidPayments.length / payments.length) * 100)
      : 0;

  const leaseStatus = lease?.status ?? "Active";

  const rentStatus =
    pendingPayments.length > 0
      ? {
        label: `${pendingPayments.length} pending`,
        cls: "bg-orange-400/15 text-orange-200 ring-orange-300/30",
        dot: "bg-orange-400",
      }
      : daysToDue <= 7
        ? {
          label: `Due in ${daysToDue} days`,
          cls: "bg-amber-400/15 text-amber-200 ring-amber-300/30",
          dot: "bg-amber-400",
        }
        : {
          label: "All paid",
          cls: "bg-emerald-400/15 text-emerald-200 ring-emerald-300/30",
          dot: "bg-emerald-400",
        };

  const quickActions: Array<{
    label: string;
    hint: string;
    href: string;
    icon: IconType;
    tone: string;
  }> = [
      {
        label: "Pay Rent",
        hint: "Pay this month",
        href: "/tenant-dashboard/payments",
        icon: CreditCard,
        tone: "bg-teal-400/15 text-teal-200 ring-1 ring-teal-300/20",
      },
      {
        label: "Upload Proof",
        hint: "Payment proof",
        href: "/tenant-dashboard/documents",
        icon: UploadCloud,
        tone: "bg-teal-400/15 text-teal-200 ring-1 ring-teal-300/20",
      },
      {
        label: "Documents",
        hint: `${documents.length} files`,
        href: "/tenant-dashboard/documents",
        icon: FileText,
        tone: "bg-teal-400/15 text-teal-200 ring-1 ring-teal-300/20",
      },
      {
        label: "View Lease",
        hint: `${daysLeft} days left`,
        href: "/tenant-dashboard/lease",
        icon: CalendarClock,
        tone: "bg-teal-400/15 text-teal-200 ring-1 ring-teal-300/20",
      },
    ];

  return shell(
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
      {/* ============================ HEADER ============================ */}
      <header className="tp-rise sticky top-0 z-30 -mx-4 flex items-center justify-between gap-3 bg-slate-50/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:static lg:mx-0 lg:bg-transparent lg:p-0">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white lg:hidden">
            <Home className="h-4 w-4" />
          </div>
          <div className="hidden min-w-0 lg:block">
            <p className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <span>Tenant workspace</span>
              <span className="h-1 w-1 rounded-full bg-slate-300" />
              <span>{formatLongDate(new Date(now))}</span>
            </p>
            <h1 className="truncate text-2xl font-semibold tracking-tight text-slate-950">
              {greetingFor(now)}, {firstName}
            </h1>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            aria-label="Notifications"
            onClick={() => router.push("/tenant-dashboard/notification")}
            className="relative flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-xs transition-colors hover:bg-slate-50 hover:text-slate-950"
          >
            <Bell className="h-[18px] w-[18px]" />
            {pendingPayments.length > 0 && (
              <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-orange-500 ring-2 ring-white" />
            )}
          </button>
          <span className="hidden items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 sm:inline-flex">
            <span className="h-2 w-2 rounded-full bg-emerald-500 ring-4 ring-emerald-100" />
            Account active
          </span>
          <Link
            href="/tenant-dashboard/profile"
            className="hidden h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 pr-3 text-sm font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 sm:flex"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-teal-600 to-emerald-500 text-xs font-bold text-white">
              {initial}
            </span>
            <span className="max-w-28 truncate">{tenant?.name ?? "Profile"}</span>
          </Link>
          <Link
            href="/tenant-dashboard/profile"
            aria-label="Profile"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-teal-600 to-emerald-500 text-sm font-bold text-white ring-2 ring-white lg:hidden"
          >
            {initial}
          </Link>
        </div>
      </header>

      <div className="lg:hidden">
        <p className="text-xs font-medium text-slate-500">
          {formatLongDate(new Date(now))}
        </p>
        <h1 className="truncate text-lg font-semibold tracking-tight text-slate-950">
          {greetingFor(now)}, {firstName}
        </h1>
      </div>

      {/* ===================== RENT HERO + QUICK ACCESS ===================== */}
      <section
        className="tp-rise relative isolate overflow-hidden rounded-[28px] bg-gradient-to-br from-slate-950 via-slate-900 to-teal-950 p-5 text-white shadow-2xl shadow-slate-900/20 sm:p-7"
        style={delay(60)}
      >
        <div className="pointer-events-none absolute -left-20 -top-24 -z-10 h-72 w-72 rounded-full bg-teal-400/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 right-10 -z-10 h-72 w-72 rounded-full bg-indigo-500/20 blur-3xl" />
        <div className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[size:32px_32px] [mask-image:radial-gradient(ellipse_at_top_right,black_20%,transparent_70%)]" />

        <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr] lg:items-center">
          {/* Rent */}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-teal-100 ring-1 ring-inset ring-white/15">
                <ReceiptText className="h-3.5 w-3.5" />
                Rent · {formatMonth(nextPaymentDate)}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${rentStatus.cls}`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${rentStatus.dot}`}
                />
                {rentStatus.label}
              </span>
            </div>

            <p className="mt-4 text-4xl font-semibold tabular-nums tracking-tight sm:text-5xl">
              {formatCurrency(monthlyRent)}
            </p>
            <p className="mt-2 text-sm text-slate-300">
              Next payment due on{" "}
              <span className="font-semibold text-white">
                {formatDate(nextPaymentDate)}
              </span>
              {" · "}
              <span className="font-semibold text-teal-300">
                {daysToDue === 0
                  ? "today"
                  : `in ${daysToDue} ${daysToDue === 1 ? "day" : "days"}`}
              </span>
            </p>

            <div className="mt-5 flex gap-2.5">
              <Button
                className="h-11 flex-1 rounded-xl bg-white font-semibold text-slate-950 shadow-lg shadow-black/20 hover:bg-teal-50 sm:flex-none sm:px-6"
                onClick={() => router.push("/tenant-dashboard/payments")}
              >
                <CreditCard />
                Pay Rent
              </Button>
              <Button
                variant="outline"
                className="h-11 flex-1 rounded-xl border-white/15 bg-white/10 font-semibold text-white backdrop-blur-sm hover:bg-white/15 hover:text-white sm:flex-none sm:px-6"
                onClick={() => router.push("/tenant-dashboard/payments")}
              >
                <ReceiptText />
                Invoice
              </Button>
            </div>
          </div>

          {/* Quick access */}
          <div>
            <p className="mb-3 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">
              <Sparkles className="h-3.5 w-3.5" />
              Quick access
            </p>
            <div className="grid grid-cols-4 gap-2 lg:grid-cols-2 lg:gap-3">
              {quickActions.map((action, i) => (
                <Link
                  key={action.label}
                  href={action.href}
                  className="tp-rise group flex flex-col items-center gap-2 rounded-2xl bg-white/[0.06] p-3 text-center ring-1 ring-inset ring-white/10 transition-all hover:-translate-y-0.5 hover:bg-white/[0.12] hover:ring-white/20 lg:flex-row lg:gap-3 lg:text-left"
                  style={delay(140 + i * 50)}
                >
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${action.tone}`}
                  >
                    <action.icon className="h-5 w-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[11px] font-semibold leading-tight text-white lg:truncate lg:text-sm">
                      {action.label}
                    </span>
                    <span className="hidden truncate text-[11px] text-slate-400 lg:block">
                      {action.hint}
                    </span>
                  </span>
                </Link>
              ))}
            </div>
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
            label="Monthly rent"
            value={formatCurrency(monthlyRent)}
            icon={CreditCard}
            tone="bg-slate-100 text-slate-700"
            href="/tenant-dashboard/payments"
          >
            Due on day {lease?.rentDueDay ?? 5}
          </KpiCell>
          <KpiCell
            label="Paid"
            value={String(paidPayments.length)}
            icon={CheckCircle2}
            tone="bg-slate-100 text-slate-700"
            href="/tenant-dashboard/payments"
          >
            {payments.length > 0
              ? `${paidShare}% of all payments`
              : "No payments yet"}
          </KpiCell>
          <KpiCell
            label="Pending"
            value={String(pendingPayments.length)}
            icon={Clock}
            tone={
              pendingPayments.length > 0
                ? "bg-amber-50 text-amber-700"
                : "bg-slate-100 text-slate-500"
            }
            valueClass={
              pendingPayments.length > 0 ? "text-orange-600" : "text-slate-950"
            }
            href="/tenant-dashboard/payments"
          >
            {pendingPayments.length > 0 ? (
              <span className="font-medium text-orange-600">
                Needs your attention
              </span>
            ) : (
              "You're all caught up"
            )}
          </KpiCell>
          <KpiCell
            label="Lease ends in"
            value={`${daysLeft} days`}
            icon={CalendarClock}
            tone="bg-slate-100 text-slate-700"
            href="/tenant-dashboard/lease"
          >
            {formatDate(leaseEndDate)}
          </KpiCell>
        </div>
      </section>

      {/* ===================== LEASE + PROPERTY ===================== */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Panel
          index={180}
          title="Lease overview"
          description={`${daysLeft} days remaining`}
          className="lg:col-span-2"
          action={
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              {leaseStatus}
            </span>
          }
        >
          {/* Timeline */}
          <div className="rounded-2xl border border-slate-100 bg-slate-50/60 p-4 sm:p-5">
            <div className="flex items-end justify-between text-xs">
              <div>
                <p className="text-slate-500">Start</p>
                <p className="font-semibold text-slate-950">
                  {formatDate(lease?.startDate)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-slate-500">End</p>
                <p className="font-semibold text-slate-950">
                  {formatDate(leaseEndDate)}
                </p>
              </div>
            </div>

            <div className="relative mt-5 h-2.5 rounded-full bg-slate-200/80">
              <div
                className="tp-fill h-full rounded-full bg-gradient-to-r from-teal-600 to-emerald-400"
                style={{ width: `${percentDone}%` }}
              />
              <div
                className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${Math.min(98, Math.max(2, percentDone))}%` }}
              >
                <span className="block h-4 w-4 rounded-full border-[3px] border-white bg-teal-600 shadow-md" />
                <span className="absolute left-1/2 top-6 -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  Today
                </span>
              </div>
            </div>
            <div className="h-6" />
          </div>

          <div className="mt-4 grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-slate-100 p-3">
              <p className="text-[11px] font-medium text-slate-500">
                Completed
              </p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums text-slate-950">
                {percentDone}%
              </p>
            </div>
            <div className="rounded-xl border border-slate-100 p-3">
              <p className="text-[11px] font-medium text-slate-500">
                Remaining
              </p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums text-teal-700">
                {percentLeft}%
              </p>
            </div>
            <div className="rounded-xl border border-slate-100 p-3">
              <p className="text-[11px] font-medium text-slate-500">
                Days left
              </p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums text-slate-950">
                {daysLeft}
              </p>
            </div>
          </div>

          <Link
            href="/tenant-dashboard/lease"
            className="mt-4 flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            View lease details
            <ChevronRight className="h-4 w-4 text-slate-400" />
          </Link>
        </Panel>

        {/* Property */}
        <section
          className="tp-rise overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_4px_16px_-8px_rgba(15,23,42,0.08)]"
          style={delay(240)}
        >
          <div
            className="relative h-36 bg-gradient-to-br from-slate-800 via-slate-700 to-slate-900 bg-cover bg-center"
            style={
              property?.image
                ? { backgroundImage: `url("${property.image}")` }
                : undefined
            }
          >
            {!property?.image && <BuildingPattern />}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 to-transparent" />
            <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white ring-1 ring-inset ring-white/25 backdrop-blur-md">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
              My home
            </span>
          </div>

          <div className="p-5">
            <h2 className="text-[15px] font-semibold tracking-tight text-slate-950">
              {propertyName}
            </h2>
            <p className="mt-1 flex items-start gap-1.5 text-xs text-slate-500">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {propertyLocation}
            </p>

            <div className="mt-3 flex flex-wrap gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700">
                <Building2 className="h-3 w-3" />
                {unit}
              </span>
              {property?.tags?.slice(0, 3).map((tag) => (
                <span
                  key={tag}
                  className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-600"
                >
                  {tag}
                </span>
              ))}
            </div>

            <div className="mt-4 flex items-center gap-3 border-t border-slate-100 pt-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                <ShieldCheck className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] text-slate-500">Property manager</p>
                <p className="truncate text-sm font-semibold text-slate-950">
                  {property?.managerName ?? "Not assigned"}
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* ===================== DOCUMENTS + PAYMENT SUMMARY ===================== */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Panel
          index={300}
          title="Recent documents"
          description={`${documents.length} ${documents.length === 1 ? "document" : "documents"} available`}
          className="lg:col-span-2"
          action={<PanelLink href="/tenant-dashboard/documents" />}
          bodyClassName="flex-1 pt-4"
        >
          {recentDocuments.length ? (
            <ul className="divide-y divide-slate-100 border-t border-slate-100">
              {recentDocuments.map((document) => (
                <li
                  key={`${document.title}-${document.fileUrl}`}
                  className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-slate-50/70"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                    <FileText className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-950">
                      {document.title}
                    </p>
                    <span className="mt-0.5 inline-block rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                      {document.category ?? "Document"}
                    </span>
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
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                  >
                    <Download className="h-4 w-4" />
                    <span className="hidden sm:inline">Download</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="px-5 pb-5">
              <div className="flex flex-col items-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-10 text-center">
                <FileText className="h-8 w-8 text-slate-300" />
                <p className="mt-2 text-sm font-semibold text-slate-700">
                  No documents yet
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Lease, receipts and ID proofs will show up here.
                </p>
                <Link
                  href="/tenant-dashboard/documents"
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <UploadCloud className="h-3.5 w-3.5" />
                  Upload document
                </Link>
              </div>
            </div>
          )}
        </Panel>

        <Panel
          index={360}
          title="Payment summary"
          description={`${payments.length} ${payments.length === 1 ? "payment" : "payments"} recorded`}
          action={
            <PanelLink href="/tenant-dashboard/payments" label="History" />
          }
        >
          <div className="flex items-end justify-between">
            <p className="text-3xl font-semibold tabular-nums tracking-tight text-slate-950">
              {paidShare}%
            </p>
            <p className="text-xs text-slate-500">paid on record</p>
          </div>

          <div className="mt-3 flex h-3 gap-1 overflow-hidden rounded-full">
            {paidPayments.length > 0 && (
              <div
                className="tp-fill h-full rounded-full bg-teal-600"
                style={{ width: `${paidShare}%` }}
              />
            )}
            <div
              className={`h-full flex-1 rounded-full ${pendingPayments.length > 0 ? "bg-amber-300" : "bg-slate-100"}`}
            />
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600">
                <span className="h-2 w-2 rounded-full bg-teal-600" />
                Paid
              </p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums text-slate-950">
                {paidPayments.length}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600">
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                Pending
              </p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums text-slate-950">
                {pendingPayments.length}
              </p>
            </div>
          </div>

          <Link
            href="/tenant-dashboard/payments"
            className="mt-4 flex h-10 items-center justify-center gap-1.5 rounded-xl bg-slate-900 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
          >
            <CreditCard className="h-4 w-4" />
            {pendingPayments.length > 0 ? "Pay pending rent" : "Go to payments"}
          </Link>
        </Panel>
      </div>
    </div>,
  );
}
