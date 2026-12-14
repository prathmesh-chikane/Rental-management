"use client";
// हे Next.js App Router पेज आहे: संबंधित URL वर UI दाखवते आणि API मधून डेटा आणते.

// =============================================================================
// Tenant Profile — SaaS UI (RentalHub)
//
// Logic junach: profile dakhavne, edit -> PUT /tenants/:id, nantar
// fetchPortalData(true) aani localStorage "user" update. Fakt UI navin aahe.
// =============================================================================

import {
  useEffect,
  useState,
  type ComponentType,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Bell,
  Building2,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Edit3,
  FileText,
  Home,
  IndianRupee,
  Layers,
  LayoutDashboard,
  Loader2,
  Mail,
  Phone,
  RefreshCw,
  Save,
  ShieldCheck,
  Siren,
  UserRound,
  Wallet,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api-client";
import { useTenantPortalStore } from "@/lib/stores/useTenantPortalStore";

// =============================================================================
// 1. TYPES
// =============================================================================

type IconType = ComponentType<{ className?: string }>;

type TenantProfile = {
  _id?: string;
  id?: string;
  name: string;
  email: string;
  phone: string;
  emergencyContact: string;
  propertyName: string;
  unit: string;
  wing: string;
  monthlyRent: number;
  securityDeposit: number;
  moveInDate: string;
  leaseEndDate: string;
  aadhaarNumber: string;
  policeVerification: string;
  status: string;
  notes: string;
};

type ProfileForm = {
  name: string;
  email: string;
  phone: string;
  emergencyContact: string;
};

const EMPTY_FORM: ProfileForm = {
  name: "",
  email: "",
  phone: "",
  emergencyContact: "",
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

// Tarikh asel tar "01 Apr 2025", nahitar jasa aahe tasa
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

function getTenantId(tenant: TenantProfile) {
  return tenant.id ?? tenant._id;
}

function initialsOf(name?: string) {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "T";
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

// Verification cha rang
function verificationStyle(value?: string) {
  const v = String(value || "Pending").toLowerCase();
  if (v === "verified" || v === "completed" || v === "done")
    return {
      cls: "bg-emerald-400/15 text-emerald-200 ring-emerald-300/30",
      dot: "bg-emerald-400",
    };
  if (v === "rejected" || v === "failed")
    return {
      cls: "bg-rose-400/15 text-rose-200 ring-rose-300/30",
      dot: "bg-rose-400",
    };
  return {
    cls: "bg-amber-400/15 text-amber-200 ring-amber-300/30",
    dot: "bg-amber-400",
  };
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

const inputClass =
  "h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10";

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

function Panel(props: {
  title: string;
  description?: string;
  icon: IconType;
  tone: string;
  action?: ReactNode;
  className?: string;
  index?: number;
  children: ReactNode;
}) {
  return (
    <section
      className={`tp-rise rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_4px_16px_-8px_rgba(15,23,42,0.08)] ${props.className ?? ""}`}
      style={delay(props.index ?? 0)}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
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
              <p className="mt-0.5 text-xs text-slate-500">
                {props.description}
              </p>
            )}
          </div>
        </div>
        {props.action}
      </div>
      <div className="mt-5">{props.children}</div>
    </section>
  );
}

function InfoRow({
  icon: Icon,
  label,
  value,
}: {
  icon: IconType;
  label: string;
  value?: string;
}) {
  return (
    <div className="flex items-center gap-3 py-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-medium text-slate-500">{label}</p>
        <p
          className={`truncate text-sm font-semibold ${value ? "text-slate-950" : "text-slate-400"}`}
        >
          {value || "Not available"}
        </p>
      </div>
    </div>
  );
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
      <p className="text-[11px] font-medium text-slate-500">{label}</p>
      <p className="mt-0.5 truncate text-sm font-semibold text-slate-950">
        {value}
      </p>
    </div>
  );
}

function FormField(props: {
  label: string;
  icon: IconType;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-xs font-semibold text-slate-700">
        {props.label}
        {props.required && <span className="text-rose-500"> *</span>}
      </span>
      <div className="relative mt-1.5">
        <props.icon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        {props.children}
      </div>
    </label>
  );
}

// =============================================================================
// 6. PAGE
// =============================================================================

export default function ProfilePage() {
  const router = useRouter();
  const pathname = usePathname();

  const rawTenant = useTenantPortalStore((state) => state.tenant);
  const loading = useTenantPortalStore((state) => state.loading);
  const fetchPortalData = useTenantPortalStore(
    (state) => state.fetchPortalData,
  );

  const tenant = rawTenant as TenantProfile | null;

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [form, setForm] = useState<ProfileForm>(EMPTY_FORM);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    void fetchPortalData();
  }, [fetchPortalData]);

  // ----- Edit logic (junach) -----
  function startEditing() {
    if (!tenant) return;
    setForm({
      name: tenant.name ?? "",
      email: tenant.email ?? "",
      phone: tenant.phone ?? "",
      emergencyContact: tenant.emergencyContact ?? "",
    });
    setError("");
    setSuccess("");
    setEditing(true);
  }

  function cancelEditing() {
    if (!tenant) return;
    setForm({
      name: tenant.name ?? "",
      email: tenant.email ?? "",
      phone: tenant.phone ?? "",
      emergencyContact: tenant.emergencyContact ?? "",
    });
    setError("");
    setEditing(false);
  }

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await fetchPortalData(true);
    } finally {
      setRefreshing(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!tenant) {
      setError("Tenant profile is unavailable.");
      return;
    }

    const id = getTenantId(tenant);

    if (!id) {
      setError("Tenant ID is missing.");
      return;
    }

    if (!form.name.trim()) {
      setError("Name is required.");
      return;
    }

    if (!form.phone.trim()) {
      setError("Phone number is required.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      await api.put(`/tenants/${id}`, {
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        emergencyContact: form.emergencyContact.trim(),
      });

      await fetchPortalData(true);

      const rawUser = localStorage.getItem("user");
      const storedUser = rawUser ? JSON.parse(rawUser) : {};

      localStorage.setItem(
        "user",
        JSON.stringify({
          ...storedUser,
          name: form.name.trim(),
          email: form.email.trim(),
        }),
      );

      setEditing(false);
      setSuccess("Profile updated successfully.");
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Profile could not be updated.",
      );
    } finally {
      setSaving(false);
    }
  }

  const initials = initialsOf(tenant?.name);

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
            {initials.charAt(0)}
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
  if (loading && !tenant) {
    return shell(
      <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        <Skeleton className="h-10 w-52 rounded-xl" />
        <Skeleton className="h-52 w-full rounded-3xl" />
        <div className="grid gap-5 lg:grid-cols-3">
          <Skeleton className="h-72 rounded-2xl lg:col-span-2" />
          <Skeleton className="h-72 rounded-2xl" />
        </div>
      </div>,
    );
  }

  // ----------------------------- NO TENANT -----------------------------
  if (!tenant) {
    return shell(
      <div className="flex min-h-[70vh] items-center justify-center px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50">
            <AlertCircle className="h-6 w-6 text-rose-500" />
          </div>
          <h1 className="mt-4 text-base font-semibold text-slate-950">
            Profile unavailable
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Tenant information could not be loaded.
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
  // Profile kiti purna aahe (4 contact fields)
  const contactFields = [
    tenant.name,
    tenant.email,
    tenant.phone,
    tenant.emergencyContact,
  ];
  const filled = contactFields.filter((value) =>
    String(value ?? "").trim(),
  ).length;
  const completion = Math.round((filled / contactFields.length) * 100);

  const statusLabel = tenant.status || "Active";
  const verification = tenant.policeVerification || "Pending";
  const verifyStyle = verificationStyle(verification);

  return shell(
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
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
            <span>Profile</span>
          </p>
          <h1 className="truncate text-lg font-semibold tracking-tight text-slate-950 sm:text-2xl">
            My profile
          </h1>
        </div>

        <button
          type="button"
          aria-label="Refresh profile"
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
      {error && !editing && (
        <div className="tp-rise flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span className="flex-1">{error}</span>
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => setError("")}
            className="cursor-pointer rounded-md p-1 text-rose-500 hover:bg-rose-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {success && (
        <div className="tp-rise flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span className="flex-1">{success}</span>
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => setSuccess("")}
            className="cursor-pointer rounded-md p-1 text-emerald-600 hover:bg-emerald-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* ============================ HERO ============================ */}
      <section
        className="tp-rise relative isolate overflow-hidden rounded-3xl bg-slate-950 p-5 text-white shadow-2xl shadow-slate-900/20 sm:p-7"
        style={delay(60)}
      >
        <div className="pointer-events-none absolute -left-20 -top-24 -z-10 h-72 w-72 rounded-full bg-teal-500/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 right-10 -z-10 h-72 w-72 rounded-full bg-emerald-500/20 blur-3xl" />
        <div className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[size:32px_32px] [mask-image:radial-gradient(ellipse_at_top_right,black_20%,transparent_70%)]" />

        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-4 sm:gap-5">
            <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-3xl bg-gradient-to-br from-teal-400 to-emerald-500 text-2xl font-bold text-slate-950 shadow-lg shadow-teal-500/30 ring-4 ring-white/10 sm:h-24 sm:w-24 sm:text-3xl">
              {initials}
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-2xl font-semibold tracking-tight sm:text-3xl">
                {tenant.name || "Tenant"}
              </h2>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-300">
                <Building2 className="h-4 w-4 shrink-0 text-teal-300" />
                <span className="truncate">
                  {tenant.propertyName || "Property"} · {tenant.unit || "Unit"}
                </span>
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/15 px-2.5 py-1 text-xs font-semibold capitalize text-emerald-200 ring-1 ring-inset ring-emerald-300/30">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  {statusLabel}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${verifyStyle.cls}`}
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Police verification: {verification}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end lg:flex-col lg:items-end">
            {/* Profile completion */}
            <div className="w-full rounded-2xl bg-white/[0.06] p-3.5 ring-1 ring-inset ring-white/10 sm:w-64">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Profile complete</span>
                <span className="font-semibold text-teal-300">
                  {completion}%
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                <div
                  className="tp-fill h-full rounded-full bg-gradient-to-r from-teal-400 to-emerald-300"
                  style={{ width: `${completion}%` }}
                />
              </div>
            </div>

            {!editing && (
              <button
                type="button"
                onClick={startEditing}
                className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-slate-950 shadow-lg shadow-black/20 transition-colors hover:bg-teal-50 sm:w-auto"
              >
                <Edit3 className="h-4 w-4" />
                Edit profile
              </button>
            )}
          </div>
        </div>
      </section>

      {/* ===================== DETAILS GRID ===================== */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Personal details / edit form */}
        <Panel
          index={120}
          title="Personal details"
          description={
            editing
              ? "Update your contact information"
              : "Your contact information"
          }
          icon={UserRound}
          tone="bg-teal-50 text-teal-700"
          className="lg:col-span-2"
          action={
            editing ? (
              <button
                type="button"
                aria-label="Cancel editing"
                onClick={cancelEditing}
                disabled={saving}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={startEditing}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Edit
              </button>
            )
          }
        >
          {editing ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField label="Full name" icon={UserRound} required>
                  <input
                    value={form.name}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        name: event.target.value,
                      }))
                    }
                    autoComplete="name"
                    className={inputClass}
                  />
                </FormField>

                <FormField label="Email address" icon={Mail}>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        email: event.target.value,
                      }))
                    }
                    autoComplete="email"
                    className={inputClass}
                  />
                </FormField>

                <FormField label="Phone number" icon={Phone} required>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={form.phone}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        phone: event.target.value,
                      }))
                    }
                    autoComplete="tel"
                    className={inputClass}
                  />
                </FormField>

                <FormField label="Emergency contact" icon={Siren}>
                  <input
                    value={form.emergencyContact}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        emergencyContact: event.target.value,
                      }))
                    }
                    placeholder="Name and phone number"
                    className={inputClass}
                  />
                </FormField>
              </div>

              <div className="flex gap-3 border-t border-slate-100 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 flex-1 rounded-xl bg-white font-semibold sm:flex-none sm:px-6"
                  disabled={saving}
                  onClick={cancelEditing}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  className="h-11 flex-1 rounded-xl bg-slate-900 font-semibold text-white hover:bg-slate-800 sm:flex-none sm:px-6"
                  disabled={saving}
                >
                  {saving ? <Loader2 className="animate-spin" /> : <Save />}
                  {saving ? "Saving..." : "Save changes"}
                </Button>
              </div>
            </form>
          ) : (
            <div className="-mt-2 grid grid-cols-1 divide-y divide-slate-100 sm:grid-cols-2 sm:gap-x-6 sm:divide-y-0">
              <InfoRow icon={UserRound} label="Full name" value={tenant.name} />
              <InfoRow icon={Mail} label="Email address" value={tenant.email} />
              <InfoRow icon={Phone} label="Phone number" value={tenant.phone} />
              <InfoRow
                icon={Siren}
                label="Emergency contact"
                value={tenant.emergencyContact}
              />
            </div>
          )}
        </Panel>

        {/* Property */}
        <Panel
          index={180}
          title="Property details"
          description="Your current rental"
          icon={Building2}
          tone="bg-violet-50 text-violet-700"
        >
          <div className="-mt-2 divide-y divide-slate-100">
            <InfoRow icon={Home} label="Property" value={tenant.propertyName} />
            <InfoRow icon={Building2} label="Unit" value={tenant.unit} />
            <InfoRow icon={Layers} label="Wing" value={tenant.wing} />
          </div>
        </Panel>
      </div>

      {/* ===================== LEASE & VERIFICATION ===================== */}
      <Panel
        index={240}
        title="Lease & verification"
        description="Rental account summary"
        icon={ShieldCheck}
        tone="bg-emerald-50 text-emerald-700"
        action={
          <Link
            href="/tenant-dashboard/lease"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            View lease
          </Link>
        }
      >
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile
            label="Monthly rent"
            value={formatCurrency(Number(tenant.monthlyRent || 0))}
          />
          <StatTile
            label="Security deposit"
            value={formatCurrency(Number(tenant.securityDeposit || 0))}
          />
          <StatTile
            label="Move-in date"
            value={formatDate(tenant.moveInDate)}
          />
          <StatTile
            label="Lease end date"
            value={formatDate(tenant.leaseEndDate)}
          />
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="flex items-center gap-3 rounded-xl border border-slate-100 p-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
              <IndianRupee className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] text-slate-500">Account status</p>
              <p className="truncate text-sm font-semibold capitalize text-slate-950">
                {statusLabel}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-slate-100 p-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <ShieldCheck className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] text-slate-500">Police verification</p>
              <p className="truncate text-sm font-semibold text-slate-950">
                {verification}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-slate-100 p-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
              <CalendarCheck className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] text-slate-500">Tenant since</p>
              <p className="truncate text-sm font-semibold text-slate-950">
                {formatDate(tenant.moveInDate)}
              </p>
            </div>
          </div>
        </div>

        <p className="mt-4 flex items-center gap-1.5 text-[11px] text-slate-400">
          <Wallet className="h-3.5 w-3.5" />
          Rent and lease details are managed by your landlord. Contact them to
          request changes.
        </p>
      </Panel>

      <div className="flex justify-end">
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            localStorage.removeItem("access_token");
            localStorage.removeItem("user");
            router.push("/tenant-login");
          }}
          className="border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
        >
          Logout
        </Button>
      </div>
    </div>,
  );
}
