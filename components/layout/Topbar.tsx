"use client";

import {
  Bell,
  ChevronDown,
  ChevronRight,
  Clock,
  IndianRupee,
  ShieldAlert,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { SidebarTrigger } from "@/components/ui/sidebar";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api-client";

const breadcrumbGroups: Record<string, string> = {
  properties: "Properties",
  tenants: "Properties",
  leases: "Properties",
  maintenance: "Properties",
  documents: "Properties",

  "rent-payments": "Payments",
  expenses: "Payments",
  "billing&Invoice": "Payments",

  reports: "Reports",
  communication: "Reports",

  "staff-vendors": "Management",
  settings: "Management",
};

const pageLabels: Record<string, string> = {
  dashboard: "Dashboard",

  properties: "Properties & Units",
  tenants: "Tenants",
  leases: "Leases",
  maintenance: "Maintenance",
  documents: "Documents",

  "rent-payments": "Rent & Payments",
  expenses: "Expenses",
  "billing&Invoice": "Billing & Invoices",

  reports: "Reports & Analytics",
  communication: "Communication",

  "staff-vendors": "Staff & Vendors",
  settings: "Settings",
};

// =============================================================================
// NOTIFICATIONS — Lease alerts + Payment alerts donhi ekach bell madhe
// =============================================================================

// !!! Tumchya backend madhe payments cha endpoint vegla asel tar fakt ha ek naav badla !!!
const PAYMENTS_ENDPOINT = "/rent-payments";

// Payment due hone la kiti divas shillak astat tevha "Due soon" dakhvaycha
const DUE_SOON_DAYS = 7;

// Backend kadun yenara lease
type LeaseNotification = {
  _id?: string;
  leaseNumber: string;
  tenantName: string;
  propertyName: string;
  unit: string;
  endDate: string;
  status: "Active" | "Expiring Soon" | "Expired";
};

// Backend kadun yenara payment (field naav tumchya payments API pramane adjust kara)
type PaymentNotification = {
  _id?: string;
  invoiceNumber?: string;
  tenantName?: string;
  propertyName?: string;
  unit?: string;
  dueDate?: string;
  status?: string; // "Pending" | "Paid" | "Overdue" ...
};

// Bell madhe dakhvaychi ek oli — lease kiva payment, donhi ya ekach shape madhe
type AlertItem = {
  id: string;
  kind: "lease" | "payment";
  severity: "danger" | "warning"; // danger = lal, warning = pivla
  title: string;
  subtitle: string;
  detail: string;
  href: string;
};

// Server kadhi array deto, kadhi { data: [...] } — donhi chalte
function toList<T>(response: T[] | { data?: T[] } | null | undefined): T[] {
  if (Array.isArray(response)) return response;
  return response?.data ?? [];
}

function formatDueDate(date: Date): string {
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

// Lease -> AlertItem. Fakt Expiring Soon ani Expired dakhvaycha
function leaseToAlert(lease: LeaseNotification): AlertItem | null {
  if (lease.status !== "Expiring Soon" && lease.status !== "Expired") {
    return null;
  }
  return {
    id: `lease-${lease._id ?? lease.leaseNumber}`,
    kind: "lease",
    severity: lease.status === "Expired" ? "danger" : "warning",
    title: `${lease.tenantName} · ${lease.unit}`,
    subtitle: `${lease.propertyName} (${lease.leaseNumber})`,
    detail: `${lease.status} · Ends: ${lease.endDate}`,
    href: "/leases",
  };
}

// Payment -> AlertItem.
//  - Overdue (status Overdue kiva Pending pan dueDate nighun geli) = lal
//  - Pending ani due date 7 divsat = pivla "Due soon"
//  - Paid / baki = dakhvaychach nahi
function paymentToAlert(
  payment: PaymentNotification,
  today: Date,
): AlertItem | null {
  const status = String(payment.status ?? "").toLowerCase();
  const isUnpaid = ["pending", "partial", "unpaid", "overdue"].includes(status);
  if (!isUnpaid) return null;

  const dueDate = payment.dueDate ? new Date(payment.dueDate) : null;
  const hasValidDate = dueDate !== null && !Number.isNaN(dueDate.getTime());

  const isOverdue =
    status === "overdue" || (hasValidDate && dueDate.getTime() < today.getTime());

  let isDueSoon = false;
  if (!isOverdue && hasValidDate) {
    const daysLeft = Math.ceil(
      (dueDate.getTime() - today.getTime()) / (24 * 60 * 60 * 1000),
    );
    isDueSoon = daysLeft <= DUE_SOON_DAYS;
  }

  if (!isOverdue && !isDueSoon) return null;

  const dueText = hasValidDate ? formatDueDate(dueDate) : "—";

  return {
    id: `payment-${payment._id ?? payment.invoiceNumber ?? dueText}`,
    kind: "payment",
    severity: isOverdue ? "danger" : "warning",
    title: `${payment.tenantName ?? "Tenant"}${payment.unit ? ` · ${payment.unit}` : ""}`,
    subtitle: `${payment.propertyName ?? "Rent payment"}${payment.invoiceNumber ? ` (${payment.invoiceNumber})` : ""
      }`,
    detail: `${isOverdue ? "Payment overdue" : "Payment due soon"} · Due: ${dueText}`,
    href: "/rent-payments",
  };
}

export default function Topbar() {
  const pathname = usePathname();
  const [notifications, setNotifications] = useState<AlertItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [user, setUser] = useState<{
    name?: string;
    role?: string;
  }>({});

  // Bell button + dropdown ya donhi cha mila wrapper. Ha ref baher cha click olkhayla vaparto.
  const notificationRef = useRef<HTMLDivElement>(null);

  // Kontya veli jast navin request gelyavar junya request cha result ignore karayla
  const requestIdRef = useRef(0);

  // Leases ani Payments donhi ekatra aanto.
  // allSettled mule ek API fail zali tari dusri chaltech (bell tutat nahi).
  const loadAlerts = useCallback(async () => {
    const requestId = ++requestIdRef.current;

    const [leasesRes, paymentsRes] = await Promise.allSettled([
      api.get<LeaseNotification[] | { data?: LeaseNotification[] }>("/leases"),
      api.get<PaymentNotification[] | { data?: PaymentNotification[] }>(
        PAYMENTS_ENDPOINT,
      ),
    ]);

    // "Aaj" cha divas (raatri 12 vajata) — due date shi tulna karayla
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const alerts: AlertItem[] = [];

    if (leasesRes.status === "fulfilled") {
      for (const lease of toList(leasesRes.value)) {
        const alert = leaseToAlert(lease);
        if (alert) alerts.push(alert);
      }
    }

    if (paymentsRes.status === "fulfilled") {
      for (const payment of toList(paymentsRes.value)) {
        const alert = paymentToAlert(payment, today);
        if (alert) alerts.push(alert);
      }
    }

    // Lal (danger) pahile, mag pivle (warning)
    alerts.sort(
      (a, b) =>
        Number(b.severity === "danger") - Number(a.severity === "danger"),
    );

    // Fakt sarvat navin request cha result vapra
    if (requestId === requestIdRef.current) setNotifications(alerts);
  }, []);

  // Alerts parat parat aanayche — fakt refresh var avlambun rahu naye:
  //  1. Page badalla ki (pathname badalla)
  //  2. Browser tab parat open kela ki (window focus)
  //  3. Pratyek 60 second la
  //  4. Konatya page ne "alerts:refresh" event dila ki (payment/lease save kelyavar)
  useEffect(() => {
    void loadAlerts();

    function handleRefresh() {
      void loadAlerts();
    }

    window.addEventListener("focus", handleRefresh);
    window.addEventListener("alerts:refresh", handleRefresh);
    const intervalId = window.setInterval(handleRefresh, 60_000);

    return () => {
      window.removeEventListener("focus", handleRefresh);
      window.removeEventListener("alerts:refresh", handleRefresh);
      window.clearInterval(intervalId);
      requestIdRef.current += 1; // unmount nantar yenara result ignore
    };
  }, [loadAlerts, pathname]);

  // Dropdown open astana: bahercha click kiva Esc key dabla ki dropdown band kara
  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(event: MouseEvent) {
      // Click wrapper chya baher zala tarach band kara
      // (bell var click zala tar to onClick toggle handle karto)
      if (
        notificationRef.current &&
        !notificationRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setIsOpen(false);
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);

    // Dropdown band zala ki listeners kadhun taka (memory leak nako)
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isOpen]);

  const segments = pathname.split("/").filter(Boolean);

  const currentSegment = segments[0] || "dashboard";

  const sectionName = breadcrumbGroups[currentSegment];

  const currentPage =
    pageLabels[currentSegment] || currentSegment;

  const isDetailPage = segments.length > 1;


  //profil 
  // LocalStorage madhun logged-in user chi mahiti ghe
  useEffect(() => {
    const savedUser = localStorage.getItem("user");

    if (savedUser) {
      try {
        setUser(JSON.parse(savedUser));
      } catch {
        localStorage.removeItem("user");
      }
    }
  }, []);

  // User name madhun initials generate kar
  const initials = (user.name || "Admin")
    .trim()
    .split(/\s+/)
    .map((name) => name[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  //------------ profile end --------------
  return (
    <header className="sticky top-0 z-50 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 shadow-sm sm:px-6">

      {/* Left Section: Sidebar + Breadcrumb */}
      <div className="flex min-w-0 flex-1 items-center gap-4">

        <SidebarTrigger
          aria-label="Toggle navigation"
          className="shrink-0 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
        />

        {/* Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="flex min-w-0 items-center gap-2 overflow-hidden text-sm"
        >
          {currentSegment === "dashboard" ? (
            <span className="truncate font-semibold text-slate-900">
              Dashboard
            </span>
          ) : (
            <>
              {/* Parent Section */}
              {sectionName && (
                <>
                  <span className="shrink-0 text-slate-500">
                    {sectionName}
                  </span>

                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                </>
              )}

              {/* Main Page */}
              {isDetailPage ? (
                <>
                  <Link
                    href={`/${currentSegment}`}
                    className="shrink-0 text-slate-500 transition hover:text-slate-900"
                  >
                    {currentPage}
                  </Link>

                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />

                </>
              ) : (
                <span className="truncate font-semibold text-slate-900">
                  {currentPage}
                </span>
              )}
            </>
          )}
        </nav>
      </div>

      {/* Right Section: Notifications + Profile */}
      <div className="flex shrink-0 items-center gap-4 pl-3">

        {/* Notification Bell + Dropdown */}
        <div className="relative" ref={notificationRef}>
          <button
            type="button"
            aria-label="Notifications"
            aria-expanded={isOpen}
            onClick={() => {
              // Ughadatana navin data aana mhanje list nehmi tajji dista
              if (!isOpen) void loadAlerts();
              setIsOpen((prev) => !prev);
            }}
            className="relative cursor-pointer rounded-full p-2 text-slate-600 transition hover:bg-slate-100"
          >
            <Bell className="h-6 w-6" />

            {/* फक्त 0 पेक्षा जास्त Notifications असतील तरच लाल बॅज दाखवा */}
            {notifications.length > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-red-500 text-[10px] font-bold text-white">
                {notifications.length}
              </span>
            )}
          </button>

          {/* Dropdown List */}
          {isOpen && (
            <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl z-50">
              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-4 py-3">
                <span className="text-sm font-bold text-slate-900">
                  Alerts
                </span>
                <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-bold text-indigo-600">
                  {notifications.length}
                </span>
              </div>

              <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
                {notifications.length === 0 ? (
                  <p className="p-6 text-center text-xs font-medium text-slate-500">
                    No lease or payment alerts! 🎉
                  </p>
                ) : (
                  notifications.map((item) => (
                    <Link
                      key={item.id}
                      href={item.href}
                      onClick={() => setIsOpen(false)}
                      className="flex items-start gap-3 px-4 py-3 transition hover:bg-slate-50"
                    >
                      {/* Icon: lease = ShieldAlert / Clock, payment = ₹. Rang: lal (danger) / pivla (warning) */}
                      <span
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${item.severity === "danger"
                          ? "bg-rose-100 text-rose-600"
                          : "bg-amber-100 text-amber-600"
                          }`}
                      >
                        {item.kind === "payment" ? (
                          <IndianRupee className="h-4 w-4" />
                        ) : item.severity === "danger" ? (
                          <ShieldAlert className="h-4 w-4" />
                        ) : (
                          <Clock className="h-4 w-4" />
                        )}
                      </span>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-slate-900">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {item.subtitle}
                        </p>
                        <p
                          className={`mt-0.5 text-[11px] font-semibold ${item.severity === "danger"
                            ? "text-rose-600"
                            : "text-amber-600"
                            }`}
                        >
                          {item.detail}
                        </p>
                      </div>
                    </Link>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Profile */}
        <div className="flex items-center gap-3 border-l border-slate-200 pl-4">

          {/* Dynamic Initials */}
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-500 text-sm font-semibold text-white">
            {initials}
          </div>

          {/* Dynamic User Name & Role */}
          <div className="hidden sm:block">
            <p className="text-sm font-semibold text-slate-900">
              {user.name || "Admin"}
            </p>

            <p className="text-xs text-slate-500">
              {user.role || "Admin"}
            </p>
          </div>

          <ChevronDown className="hidden h-4 w-4 text-slate-600 sm:block" />
        </div>
      </div>
    </header>
  );
}