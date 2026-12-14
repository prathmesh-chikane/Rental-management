"use client";
// हे Next.js App Router पेज आहे: संबंधित URL वर UI दाखवते आणि API मधून डेटा आणते.

// =============================================================================
// Tenant Notifications — SaaS UI (RentalHub)
//
// Logic junach: payments / lease / documents madhun notifications banvto,
// All / Unread filter, ek-ek kiva sagle "read" mark karne. Fakt UI navin aahe.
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
  ArrowLeft,
  ArrowRight,
  Bell,
  BellOff,
  CalendarClock,
  CalendarDays,
  CheckCheck,
  CreditCard,
  FileText,
  Home,
  LayoutDashboard,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserRound,
} from "lucide-react";

import { Skeleton } from "@/components/ui/skeleton";
import { useTenantPortalStore } from "@/lib/stores/useTenantPortalStore";

// =============================================================================
// 1. TYPES
// =============================================================================

type NotificationFilter = "All" | "Unread";
type NotificationType = "payment" | "lease" | "document" | "info";
type IconType = ComponentType<{ className?: string }>;

type NotificationItem = {
  id: string;
  title: string;
  message: string;
  time: string;
  type: NotificationType;
  unread: boolean;
};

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
  if (!value) return "Recently";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

// Pratyek prakarcha icon, rang, label aani "View" link
const TYPE_META: Record<
  NotificationType,
  { icon: IconType; tone: string; label: string; href: string; action: string }
> = {
  payment: {
    icon: CreditCard,
    tone: "bg-orange-50 text-orange-600 ring-orange-100",
    label: "Payment",
    href: "/tenant-dashboard/payments",
    action: "View payment",
  },
  lease: {
    icon: ShieldCheck,
    tone: "bg-teal-50 text-teal-700 ring-teal-100",
    label: "Lease",
    href: "/tenant-dashboard/lease",
    action: "View lease",
  },
  document: {
    icon: FileText,
    tone: "bg-violet-50 text-violet-700 ring-violet-100",
    label: "Document",
    href: "/tenant-dashboard/documents",
    action: "Open documents",
  },
  info: {
    icon: Sparkles,
    tone: "bg-sky-50 text-sky-700 ring-sky-100",
    label: "Info",
    href: "/tenant-dashboard",
    action: "Go to overview",
  },
};

// =============================================================================
// 3. ANIMATION CSS (explicit from/to, reduced-motion la band)
// =============================================================================

const STYLES = `
@keyframes tp-rise {
  from { opacity: 0; transform: translateY(10px); }
  to   { opacity: 1; transform: translateY(0); }
}
.tp-rise { animation: tp-rise 450ms cubic-bezier(0.2, 0.8, 0.2, 1) both; }
@media (prefers-reduced-motion: reduce) {
  .tp-rise { animation: none; }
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
// 5. PAGE
// =============================================================================

export default function NotificationPage() {
  const pathname = usePathname();

  const tenant = useTenantPortalStore((state) => state.tenant);
  const payments = useTenantPortalStore((state) => state.payments);
  const lease = useTenantPortalStore((state) => state.lease);
  const documents = useTenantPortalStore((state) => state.documents);
  const loading = useTenantPortalStore((state) => state.loading);
  const fetchPortalData = useTenantPortalStore(
    (state) => state.fetchPortalData,
  );

  const [filter, setFilter] = useState<NotificationFilter>("All");
  const [readIds, setReadIds] = useState<Set<string>>(() => new Set());
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    void fetchPortalData();
  }, [fetchPortalData]);

  // ----- Notifications banvne (logic junach) -----
  const notifications = useMemo<NotificationItem[]>(() => {
    const items: NotificationItem[] = [];

    for (const payment of payments) {
      if (payment.status === "Paid") continue;
      items.push({
        id: `payment-${payment.id ?? payment._id ?? payment.receiptNo}`,
        title:
          payment.status === "Overdue" ? "Payment overdue" : "Payment pending",
        message: `${formatCurrency(Number(payment.amount || 0))} payment is due on ${formatDate(payment.date)}.`,
        time: payment.date ?? "",
        type: "payment",
        unread: true,
      });
    }

    if (lease) {
      items.push({
        id: `lease-${lease.id ?? lease._id ?? lease.leaseNumber}`,
        title: "Lease details available",
        message: `Your lease for ${lease.propertyName ?? "your property"} expires on ${formatDate(lease.endDate)}.`,
        time: lease.endDate ?? "",
        type: "lease",
        unread: true,
      });
    }

    for (const document of documents) {
      if (document.status === "Expired") {
        items.push({
          id: `document-${document.id ?? document._id ?? document.title}`,
          title: "Document expired",
          message: `${document.title} has expired. Please upload an updated copy.`,
          time: document.expiryDate || document.createdAt || "",
          type: "document",
          unread: true,
        });
      } else if (document.status === "Expiring Soon") {
        items.push({
          id: `document-${document.id ?? document._id ?? document.title}`,
          title: "Document expiring soon",
          message: `${document.title} expires on ${formatDate(document.expiryDate)}.`,
          time: document.expiryDate || document.createdAt || "",
          type: "document",
          unread: true,
        });
      }
    }

    items.push({
      id: "welcome",
      title: "Welcome to your tenant portal",
      message: tenant?.name
        ? `Hello ${tenant.name}, your rental information is available here.`
        : "Your rental information is available here.",
      time: "",
      type: "info",
      unread: true,
    });

    return items
      .map((item) => ({ ...item, unread: !readIds.has(item.id) }))
      .sort((a, b) => {
        const first = new Date(a.time).getTime();
        const second = new Date(b.time).getTime();
        if (!Number.isFinite(first)) return 1;
        if (!Number.isFinite(second)) return -1;
        return second - first;
      });
  }, [payments, lease, documents, tenant, readIds]);

  const visibleNotifications = useMemo(
    () =>
      filter === "Unread"
        ? notifications.filter((item) => item.unread)
        : notifications,
    [notifications, filter],
  );

  const unreadCount = notifications.filter((item) => item.unread).length;

  // Prakarpramane unread count (hero madhe chips sathi)
  const typeCounts = useMemo(() => {
    const counts: Record<NotificationType, number> = {
      payment: 0,
      lease: 0,
      document: 0,
      info: 0,
    };
    for (const item of notifications) if (item.unread) counts[item.type] += 1;
    return counts;
  }, [notifications]);

  function markAsRead(id: string) {
    setReadIds((current) => {
      const next = new Set(current);
      next.add(id);
      return next;
    });
  }

  function markAllAsRead() {
    setReadIds(new Set(notifications.map((item) => item.id)));
  }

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
                <span className="flex-1">{item.label}</span>
                {item.href === "/tenant-dashboard/notification" &&
                  unreadCount > 0 && (
                    <span
                      className={`rounded-full px-1.5 text-[10px] font-bold tabular-nums ${
                        active
                          ? "bg-white text-slate-900"
                          : "bg-teal-600 text-white"
                      }`}
                    >
                      {unreadCount}
                    </span>
                  )}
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
  if (loading && notifications.length === 0) {
    return shell(
      <div className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        <Skeleton className="h-10 w-52 rounded-xl" />
        <Skeleton className="h-40 w-full rounded-3xl" />
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-24 w-full rounded-2xl" />
      </div>,
    );
  }

  const chips: Array<{ type: NotificationType; count: number }> = (
    ["payment", "lease", "document"] as NotificationType[]
  ).map((type) => ({ type, count: typeCounts[type] }));

  return shell(
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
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
            <span>Notifications</span>
          </p>
          <h1 className="truncate text-lg font-semibold tracking-tight text-slate-950 sm:text-2xl">
            Notifications
          </h1>
        </div>

        <button
          type="button"
          aria-label="Refresh notifications"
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

      {/* ============================ HERO ============================ */}
      <section
        className="tp-rise relative isolate overflow-hidden rounded-3xl bg-slate-950 p-5 text-white shadow-2xl shadow-slate-900/20 sm:p-7"
        style={delay(60)}
      >
        <div className="pointer-events-none absolute -left-20 -top-24 -z-10 h-72 w-72 rounded-full bg-teal-500/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 right-10 -z-10 h-72 w-72 rounded-full bg-emerald-500/20 blur-3xl" />
        <div className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[size:32px_32px] [mask-image:radial-gradient(ellipse_at_top_right,black_20%,transparent_70%)]" />

        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-center gap-4">
            <span className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-inset ring-white/15">
              <Bell className="h-6 w-6" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-orange-500 px-1 text-[10px] font-bold ring-2 ring-slate-950">
                  {unreadCount}
                </span>
              )}
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-200">
                Notification center
              </p>
              <p className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
                {unreadCount > 0
                  ? `${unreadCount} unread ${unreadCount === 1 ? "update" : "updates"}`
                  : "You're all caught up"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={markAllAsRead}
            disabled={unreadCount === 0}
            className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-slate-950 shadow-lg shadow-black/20 transition-colors hover:bg-teal-50 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-white/50 disabled:shadow-none"
          >
            <CheckCheck className="h-4 w-4" />
            Mark all as read
          </button>
        </div>

        {/* Prakarpramane chips */}
        <div className="mt-6 grid grid-cols-3 gap-2 sm:gap-3">
          {chips.map(({ type, count }) => {
            const meta = TYPE_META[type];
            return (
              <Link
                key={type}
                href={meta.href}
                className="flex items-center gap-2.5 rounded-2xl bg-white/[0.06] p-3 ring-1 ring-inset ring-white/10 transition-colors hover:bg-white/[0.12]"
              >
                <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 sm:flex">
                  <meta.icon className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-lg font-semibold tabular-nums leading-none">
                    {count}
                  </span>
                  <span className="mt-1 block truncate text-[11px] text-slate-400">
                    {meta.label}
                  </span>
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* ============================ LIST ============================ */}
      <section
        className="tp-rise rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_4px_16px_-8px_rgba(15,23,42,0.08)]"
        style={delay(120)}
      >
        <div className="flex flex-col gap-3 px-5 pt-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-[15px] font-semibold tracking-tight text-slate-950">
              All updates
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Tap a notification to mark it as read
            </p>
          </div>

          <div
            className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1"
            role="tablist"
            aria-label="Filter notifications"
          >
            {(["All", "Unread"] as NotificationFilter[]).map((item) => {
              const count = item === "All" ? notifications.length : unreadCount;
              return (
                <button
                  key={item}
                  type="button"
                  role="tab"
                  aria-selected={filter === item}
                  onClick={() => setFilter(item)}
                  className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold transition-all ${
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
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {visibleNotifications.length > 0 ? (
          <ul className="mt-4 divide-y divide-slate-100 border-t border-slate-100">
            {visibleNotifications.map((item) => {
              const meta = TYPE_META[item.type];
              return (
                <li
                  key={item.id}
                  className={`relative transition-colors ${item.unread ? "bg-teal-50/40" : "bg-white"}`}
                >
                  {item.unread && (
                    <span
                      className="absolute inset-y-0 left-0 w-1 bg-teal-500"
                      aria-hidden="true"
                    />
                  )}

                  <div className="flex gap-3 px-5 py-4">
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ${meta.tone}`}
                    >
                      <meta.icon className="h-5 w-5" />
                    </span>

                    <div className="min-w-0 flex-1">
                      {/* Title + message — dablyavar read hote */}
                      <button
                        type="button"
                        onClick={() => markAsRead(item.id)}
                        className="block w-full cursor-pointer text-left"
                        aria-label={`${item.title}${item.unread ? " (unread) — mark as read" : ""}`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <p
                            className={`text-sm ${
                              item.unread
                                ? "font-semibold text-slate-950"
                                : "font-medium text-slate-700"
                            }`}
                          >
                            {item.title}
                          </p>
                          {item.unread && (
                            <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-teal-600" />
                          )}
                        </div>
                        <p className="mt-1 text-sm leading-6 text-slate-600">
                          {item.message}
                        </p>
                      </button>

                      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2">
                        <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                          <CalendarDays className="h-3.5 w-3.5" />
                          {item.time
                            ? formatDate(item.time)
                            : "Welcome notification"}
                        </span>
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                          {meta.label}
                        </span>
                        <Link
                          href={meta.href}
                          onClick={() => markAsRead(item.id)}
                          className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-900"
                        >
                          {meta.action}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="p-5">
            <div className="flex flex-col items-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-5 py-12 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white shadow-xs ring-1 ring-slate-200">
                <BellOff className="h-5 w-5 text-slate-400" />
              </span>
              <h3 className="mt-3 text-sm font-semibold text-slate-800">
                No notifications found
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                You have no unread notifications.
              </p>
              {filter !== "All" && (
                <button
                  type="button"
                  onClick={() => setFilter("All")}
                  className="mt-3 cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Show all notifications
                </button>
              )}
            </div>
          </div>
        )}
      </section>
    </div>,
  );
}
