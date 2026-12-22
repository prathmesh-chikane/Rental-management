"use client";

// =============================================================================
// Tenant Notifications - RentalHub (SaaS style, single file, light theme)
//
// Logic unchanged: notifications are built from payments / lease / documents,
// All / Unread filter, mark one or all as read.
// New UI features: search, type filter, grouping by month, row checkboxes with
// a bulk "mark as read" bar, per-row actions. No new data or API calls.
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
  ArrowUpRight,
  Bell,
  BellOff,
  CalendarClock,
  Check,
  CheckCheck,
  ChevronRight,
  CreditCard,
  FileText,
  Home,
  LayoutDashboard,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  UserRound,
  X,
} from "lucide-react";

import { Skeleton } from "@/components/ui/skeleton";
import { useTenantPortalStore } from "@/lib/stores/useTenantPortalStore";

// =============================================================================
// 1. TYPES + TOKENS
// =============================================================================

type NotificationFilter = "All" | "Unread";
type NotificationType = "payment" | "lease" | "document" | "info";
type TypeFilter = "all" | NotificationType;
type IconType = ComponentType<{ className?: string }>;

type NotificationItem = {
  id: string;
  title: string;
  message: string;
  time: string;
  type: NotificationType;
  unread: boolean;
};

const FOCUS =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600";

const BTN =
  "inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-[13px] font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";

const BTN_PRIMARY =
  "inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-md bg-teal-600 px-3 text-[13px] font-medium text-white transition-colors hover:bg-teal-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500";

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

// Group label: "December 2026", or "General" for items without a date
function groupLabel(time: string) {
  const date = new Date(time);
  if (!time || Number.isNaN(date.getTime())) return "General";
  return date.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
}

const TYPE_META: Record<
  NotificationType,
  {
    icon: IconType;
    icon_tone: string;
    badge: string;
    label: string;
    href: string;
    action: string;
  }
> = {
  payment: {
    icon: CreditCard,
    icon_tone: "bg-orange-50 text-orange-600",
    badge: "bg-orange-50 text-orange-700 ring-orange-600/15",
    label: "Payment",
    href: "/tenant-dashboard/payments",
    action: "View payment",
  },
  lease: {
    icon: ShieldCheck,
    icon_tone: "bg-teal-50 text-teal-700",
    badge: "bg-teal-50 text-teal-700 ring-teal-600/15",
    label: "Lease",
    href: "/tenant-dashboard/lease",
    action: "View lease",
  },
  document: {
    icon: FileText,
    icon_tone: "bg-violet-50 text-violet-700",
    badge: "bg-violet-50 text-violet-700 ring-violet-600/15",
    label: "Document",
    href: "/tenant-dashboard/documents",
    action: "Open documents",
  },
  info: {
    icon: Sparkles,
    icon_tone: "bg-sky-50 text-sky-700",
    badge: "bg-sky-50 text-sky-700 ring-sky-600/15",
    label: "Info",
    href: "/tenant-dashboard",
    action: "Go to overview",
  },
};

// =============================================================================
// 3. NAVIGATION + SHELL
// =============================================================================

type NavItem = { href: string; label: string; icon: IconType; mobile: boolean };

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: "Workspace",
    items: [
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
    ],
  },
  {
    title: "Account",
    items: [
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
    ],
  },
];

const MOBILE_NAV = NAV_GROUPS.flatMap((group) => group.items).filter(
  (item) => item.mobile,
);

function isActive(pathname: string | null, href: string) {
  if (!pathname) return false;
  return href === "/tenant-dashboard"
    ? pathname === href
    : pathname.startsWith(href);
}

function PortalShell(props: {
  name?: string;
  subtitle?: string;
  unreadCount: number;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const initial = (props.name?.charAt(0) || "T").toUpperCase();

  return (
    <div className="min-h-screen bg-slate-50 text-[13px] text-slate-900 antialiased sm:text-sm">
      {/* Sidebar (desktop) */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-56 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-14 items-center gap-2.5 border-b border-slate-200 px-4">
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-teal-600 text-white">
            <Home className="h-4 w-4" />
          </span>
          <div className="min-w-0 leading-tight">
            <p className="truncate text-sm font-semibold">RentalHub</p>
            <p className="truncate text-[11px] text-slate-500">Tenant portal</p>
          </div>
        </div>

        <nav
          className="flex-1 space-y-5 overflow-y-auto px-2.5 py-4"
          aria-label="Tenant navigation"
        >
          {NAV_GROUPS.map((group) => (
            <div key={group.title}>
              <p className="px-2.5 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-500">
                {group.title}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const active = isActive(pathname, item.href);
                  const showBadge =
                    item.href === "/tenant-dashboard/notification" &&
                    props.unreadCount > 0;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={`relative flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors ${FOCUS} ${
                        active
                          ? "bg-slate-100 text-slate-900"
                          : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                      }`}
                    >
                      {active && (
                        <span className="absolute -left-2.5 top-1.5 bottom-1.5 w-0.5 rounded-full bg-teal-600" />
                      )}
                      <item.icon
                        className={`h-4 w-4 ${active ? "text-teal-600" : "text-slate-400"}`}
                      />
                      <span className="flex-1">{item.label}</span>
                      {showBadge && (
                        <span className="rounded-full bg-teal-600 px-1.5 text-[10px] font-semibold tabular-nums text-white">
                          {props.unreadCount}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <Link
          href="/tenant-dashboard/profile"
          className={`flex items-center gap-2.5 border-t border-slate-200 p-3 hover:bg-slate-50 ${FOCUS}`}
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-100 text-xs font-semibold text-teal-800">
            {initial}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-medium">
              {props.name ?? "Tenant"}
            </p>
            <p className="truncate text-[11px] text-slate-500">
              {props.subtitle ?? "Your profile"}
            </p>
          </div>
        </Link>
      </aside>

      <div className="pb-20 lg:pb-8 lg:pl-56">
        {/* Top bar with breadcrumb */}
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-6 lg:px-8">
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-teal-600 text-white lg:hidden">
            <Home className="h-4 w-4" />
          </span>
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 text-[13px]"
          >
            <Link
              href="/tenant-dashboard"
              className={`hidden rounded text-slate-500 hover:text-slate-900 sm:inline ${FOCUS}`}
            >
              Tenant portal
            </Link>
            <ChevronRight className="hidden h-3.5 w-3.5 text-slate-300 sm:inline" />
            <span className="font-medium text-slate-900">Notifications</span>
          </nav>

          <div className="ml-auto flex items-center gap-1.5">
            <Link
              href="/tenant-dashboard/notification"
              aria-label="Notifications"
              className={`relative flex h-8 w-8 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 ${FOCUS}`}
            >
              <Bell className="h-4 w-4" />
              {props.unreadCount > 0 && (
                <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-rose-500 ring-2 ring-white" />
              )}
            </Link>
            <Link
              href="/tenant-dashboard/profile"
              aria-label="Profile"
              className={`flex h-8 w-8 items-center justify-center rounded-full bg-teal-100 text-xs font-semibold text-teal-800 lg:hidden ${FOCUS}`}
            >
              {initial}
            </Link>
          </div>
        </header>

        {props.children}
      </div>

      {/* Tab bar (mobile) */}
      <nav
        className="fixed inset-x-0 bottom-0 z-50 border-t border-slate-200 bg-white/95 backdrop-blur lg:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        aria-label="Tenant navigation"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {MOBILE_NAV.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium ${FOCUS} ${
                  active ? "text-teal-700" : "text-slate-500"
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
}

// =============================================================================
// 4. PAGE
// =============================================================================

export default function NotificationPage() {
  const tenant = useTenantPortalStore((state) => state.tenant);
  const payments = useTenantPortalStore((state) => state.payments);
  const lease = useTenantPortalStore((state) => state.lease);
  const documents = useTenantPortalStore((state) => state.documents);
  const loading = useTenantPortalStore((state) => state.loading);
  const fetchPortalData = useTenantPortalStore(
    (state) => state.fetchPortalData,
  );

  const [filter, setFilter] = useState<NotificationFilter>("All");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [query, setQuery] = useState("");
  const [readIds, setReadIds] = useState<Set<string>>(() => new Set());
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    void fetchPortalData();
  }, [fetchPortalData]);

  // ----- Build notifications (logic unchanged) -----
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

  const unreadCount = notifications.filter((item) => item.unread).length;

  // ----- Filters: All/Unread (original) + type + search (new) -----
  const visibleNotifications = useMemo(() => {
    const text = query.trim().toLowerCase();
    return notifications.filter((item) => {
      if (filter === "Unread" && !item.unread) return false;
      if (typeFilter !== "all" && item.type !== typeFilter) return false;
      if (text && !`${item.title} ${item.message}`.toLowerCase().includes(text))
        return false;
      return true;
    });
  }, [notifications, filter, typeFilter, query]);

  // Group by month (the list is already sorted newest first, undated last)
  const groups = useMemo(() => {
    const map = new Map<string, NotificationItem[]>();
    for (const item of visibleNotifications) {
      const key = groupLabel(item.time);
      map.set(key, [...(map.get(key) ?? []), item]);
    }
    return Array.from(map.entries());
  }, [visibleNotifications]);

  // Unread count per type (stat strip)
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

  // Selection (only counts rows that are currently visible)
  const selectedVisible = visibleNotifications.filter((item) =>
    selected.has(item.id),
  );
  const allSelected =
    visibleNotifications.length > 0 &&
    selectedVisible.length === visibleNotifications.length;
  const someSelected = selectedVisible.length > 0 && !allSelected;

  const hasActiveFilters =
    filter !== "All" || typeFilter !== "all" || query.trim() !== "";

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

  function markSelectedAsRead() {
    setReadIds((current) => {
      const next = new Set(current);
      for (const item of selectedVisible) next.add(item.id);
      return next;
    });
    setSelected(new Set());
  }

  function toggleSelected(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    setSelected(
      allSelected
        ? new Set()
        : new Set(visibleNotifications.map((item) => item.id)),
    );
  }

  function clearFilters() {
    setFilter("All");
    setTypeFilter("all");
    setQuery("");
  }

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await fetchPortalData(true);
    } finally {
      setRefreshing(false);
    }
  }

  const shellProps = {
    name: tenant?.name,
    subtitle: tenant?.unit ?? tenant?.propertyName,
    unreadCount,
  };

  // ----------------------------- LOADING -----------------------------
  if (loading && notifications.length === 0) {
    return (
      <PortalShell {...shellProps}>
        <div className="mx-auto max-w-5xl space-y-4 px-4 py-6 sm:px-6 lg:px-8">
          <Skeleton className="h-8 w-48 rounded-md" />
          <Skeleton className="h-20 w-full rounded-lg" />
          <Skeleton className="h-10 w-full rounded-lg" />
          <Skeleton className="h-72 w-full rounded-lg" />
        </div>
      </PortalShell>
    );
  }

  const stats: Array<{
    label: string;
    value: number;
    icon: IconType;
    href?: string;
    accent?: boolean;
  }> = [
    { label: "Unread", value: unreadCount, icon: Bell, accent: true },
    {
      label: "Payments",
      value: typeCounts.payment,
      icon: CreditCard,
      href: "/tenant-dashboard/payments",
    },
    {
      label: "Lease",
      value: typeCounts.lease,
      icon: ShieldCheck,
      href: "/tenant-dashboard/lease",
    },
    {
      label: "Documents",
      value: typeCounts.document,
      icon: FileText,
      href: "/tenant-dashboard/documents",
    },
  ];

  return (
    <PortalShell {...shellProps}>
      <main className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        {/* ============================ PAGE HEADER ============================ */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
              Notifications
            </h1>
            <p className="mt-1 text-[13px] text-slate-500">
              {unreadCount > 0
                ? `You have ${unreadCount} unread ${unreadCount === 1 ? "update" : "updates"} about your rent, lease and documents.`
                : "You're all caught up. New updates will show up here."}
            </p>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void handleRefresh()}
              disabled={refreshing}
              className={`${BTN} ${FOCUS}`}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
            <button
              type="button"
              onClick={markAllAsRead}
              disabled={unreadCount === 0}
              className={`${BTN_PRIMARY} ${FOCUS}`}
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all as read
            </button>
          </div>
        </div>

        {/* ============================ STAT STRIP ============================ */}
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 shadow-xs sm:grid-cols-4">
          {stats.map((stat) => {
            const body = (
              <>
                <div className="flex items-center justify-between">
                  <dt className="text-xs font-medium text-slate-500">
                    {stat.label}
                  </dt>
                  <stat.icon
                    className={`h-4 w-4 ${stat.accent ? "text-teal-600" : "text-slate-400"}`}
                  />
                </div>
                <dd
                  className={`mt-1.5 text-2xl font-semibold tabular-nums tracking-tight ${
                    stat.accent && stat.value > 0
                      ? "text-teal-700"
                      : "text-slate-900"
                  }`}
                >
                  {stat.value}
                </dd>
              </>
            );
            return stat.href ? (
              <Link
                key={stat.label}
                href={stat.href}
                className={`block bg-white px-4 py-3 transition-colors hover:bg-slate-50 ${FOCUS}`}
              >
                {body}
              </Link>
            ) : (
              <div key={stat.label} className="bg-white px-4 py-3">
                {body}
              </div>
            );
          })}
        </dl>

        {/* ============================ TOOLBAR ============================ */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div
            className="grid shrink-0 grid-cols-2 gap-0.5 rounded-md bg-slate-200/70 p-0.5"
            role="tablist"
            aria-label="Filter notifications"
          >
            {(["All", "Unread"] as NotificationFilter[]).map((item) => {
              const count = item === "All" ? notifications.length : unreadCount;
              const active = filter === item;
              return (
                <button
                  key={item}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(item)}
                  className={`inline-flex h-7 cursor-pointer items-center justify-center gap-1.5 rounded px-3 text-[13px] font-medium transition-colors ${FOCUS} ${
                    active
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {item}
                  <span className="text-[11px] tabular-nums text-slate-500">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search notifications"
              aria-label="Search notifications"
              className="h-8 w-full rounded-md border border-slate-300 bg-white pl-8 pr-8 text-[13px] text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setQuery("")}
                className="absolute right-1.5 top-1/2 flex h-5 w-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <select
            value={typeFilter}
            onChange={(event) =>
              setTypeFilter(event.target.value as TypeFilter)
            }
            aria-label="Filter by type"
            className="h-8 cursor-pointer rounded-md border border-slate-300 bg-white px-2.5 text-[13px] text-slate-700 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
          >
            <option value="all">All types</option>
            <option value="payment">Payments</option>
            <option value="lease">Lease</option>
            <option value="document">Documents</option>
            <option value="info">Info</option>
          </select>
        </div>

        {/* ============================ LIST ============================ */}
        <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs">
          {/* List header: select all, or the bulk action bar */}
          <div className="flex h-11 items-center gap-3 border-b border-slate-200 bg-white px-4">
            <input
              type="checkbox"
              aria-label="Select all notifications"
              checked={allSelected}
              ref={(element) => {
                if (element) element.indeterminate = someSelected;
              }}
              onChange={toggleSelectAll}
              disabled={visibleNotifications.length === 0}
              className="h-4 w-4 cursor-pointer accent-teal-600"
            />
            {selectedVisible.length > 0 ? (
              <>
                <span className="text-[13px] font-medium text-slate-900">
                  {selectedVisible.length} selected
                </span>
                <div className="ml-auto flex gap-2">
                  <button
                    type="button"
                    onClick={markSelectedAsRead}
                    className={`${BTN} ${FOCUS}`}
                  >
                    <Check className="h-3.5 w-3.5" />
                    Mark as read
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelected(new Set())}
                    className={`inline-flex h-8 cursor-pointer items-center rounded-md px-2.5 text-[13px] font-medium text-slate-600 hover:bg-slate-100 ${FOCUS}`}
                  >
                    Clear
                  </button>
                </div>
              </>
            ) : (
              <span className="text-[13px] text-slate-500">
                {visibleNotifications.length}{" "}
                {visibleNotifications.length === 1
                  ? "notification"
                  : "notifications"}
              </span>
            )}
          </div>

          {visibleNotifications.length > 0 ? (
            <div>
              {groups.map(([label, items]) => (
                <div key={label}>
                  <h2 className="sticky top-14 z-10 border-b border-slate-200 bg-slate-50 px-4 py-1.5 text-xs font-medium text-slate-500">
                    {label}
                  </h2>
                  <ul className="divide-y divide-slate-100">
                    {items.map((item) => {
                      const meta = TYPE_META[item.type];
                      const checked = selected.has(item.id);
                      return (
                        <li
                          key={item.id}
                          className={`flex gap-3 px-4 py-3 transition-colors hover:bg-slate-50 ${
                            checked ? "bg-teal-50/60" : ""
                          }`}
                        >
                          <input
                            type="checkbox"
                            aria-label={`Select ${item.title}`}
                            checked={checked}
                            onChange={() => toggleSelected(item.id)}
                            className="mt-2.5 h-4 w-4 shrink-0 cursor-pointer accent-teal-600"
                          />

                          <span
                            className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${meta.icon_tone}`}
                          >
                            <meta.icon className="h-4 w-4" />
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-start gap-3">
                              <button
                                type="button"
                                onClick={() => markAsRead(item.id)}
                                className={`min-w-0 flex-1 cursor-pointer rounded text-left ${FOCUS}`}
                                aria-label={`${item.title}${item.unread ? " (unread), mark as read" : ""}`}
                              >
                                <span className="flex items-center gap-2">
                                  {item.unread && (
                                    <span
                                      className="h-1.5 w-1.5 shrink-0 rounded-full bg-teal-600"
                                      aria-hidden="true"
                                    />
                                  )}
                                  <span
                                    className={`truncate text-[13px] sm:text-sm ${
                                      item.unread
                                        ? "font-semibold text-slate-900"
                                        : "font-medium text-slate-600"
                                    }`}
                                  >
                                    {item.title}
                                  </span>
                                </span>
                                <span
                                  className={`mt-0.5 block text-[13px] leading-5 ${
                                    item.unread
                                      ? "text-slate-600"
                                      : "text-slate-500"
                                  }`}
                                >
                                  {item.message}
                                </span>
                              </button>

                              <span className="shrink-0 pt-0.5 text-xs tabular-nums text-slate-500">
                                {item.time ? formatDate(item.time) : "General"}
                              </span>
                            </div>

                            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                              <span
                                className={`inline-flex rounded px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${meta.badge}`}
                              >
                                {meta.label}
                              </span>
                              <Link
                                href={meta.href}
                                onClick={() => markAsRead(item.id)}
                                className={`inline-flex items-center gap-0.5 rounded text-xs font-medium text-teal-700 hover:text-teal-900 ${FOCUS}`}
                              >
                                {meta.action}
                                <ArrowUpRight className="h-3.5 w-3.5" />
                              </Link>
                              {item.unread && (
                                <button
                                  type="button"
                                  onClick={() => markAsRead(item.id)}
                                  className={`ml-auto inline-flex cursor-pointer items-center gap-1 rounded text-xs font-medium text-slate-500 hover:text-slate-900 ${FOCUS}`}
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  Mark as read
                                </button>
                              )}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center px-5 py-14 text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100">
                <BellOff className="h-4 w-4 text-slate-500" />
              </span>
              <h3 className="mt-3 text-sm font-semibold text-slate-900">
                No notifications found
              </h3>
              <p className="mt-1 max-w-xs text-[13px] text-slate-500">
                {hasActiveFilters
                  ? "Nothing matches your current filters."
                  : "You have no notifications right now."}
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className={`${BTN} mt-4 ${FOCUS}`}
                >
                  Clear filters
                </button>
              )}
            </div>
          )}

          {/* Footer */}
          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-500">
            <span>
              Showing {visibleNotifications.length} of {notifications.length}
            </span>
            <span>{unreadCount} unread</span>
          </div>
        </section>
      </main>
    </PortalShell>
  );
}
