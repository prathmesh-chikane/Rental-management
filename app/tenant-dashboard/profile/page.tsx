"use client";
// Tenant Profile (RentalHub)
// Logic junach: edit -> PUT /tenants/:id, PATCH /auth/profile,
// fetchPortalData(true) aani localStorage "user" update. Fakt UI navin.

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell, CalendarClock, CreditCard, FileText, LayoutDashboard,
  Building2, Edit3, Loader2, LogOut, ShieldCheck, RefreshCw, UserRound,
} from "lucide-react";

import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api-client";
import { useTenantPortalStore } from "@/lib/stores/useTenantPortalStore";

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
  policeVerification: string;
  status: string;
};

const FIELDS = [
  { key: "name", label: "Full name", type: "text", auto: "name", required: true },
  { key: "email", label: "Email", type: "email", auto: "email", required: false },
  { key: "phone", label: "Phone", type: "tel", auto: "tel", required: true },
  { key: "emergencyContact", label: "Emergency contact", type: "text", auto: "off", required: false },
] as const;

type ProfileForm = Record<(typeof FIELDS)[number]["key"], string>;

const EMPTY_FORM: ProfileForm = { name: "", email: "", phone: "", emergencyContact: "" };

const NAV = [
  { href: "/tenant-dashboard", label: "Overview", icon: LayoutDashboard, mobile: true },
  { href: "/tenant-dashboard/payments", label: "Payments", icon: CreditCard, mobile: true },
  { href: "/tenant-dashboard/lease", label: "Lease", icon: CalendarClock, mobile: true },
  { href: "/tenant-dashboard/documents", label: "Documents", icon: FileText, mobile: true },
  { href: "/tenant-dashboard/notification", label: "Notifications", icon: Bell, mobile: false },
  { href: "/tenant-dashboard/profile", label: "Profile", icon: UserRound, mobile: true },
];

const money = (v: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(v) || 0);

function formatDate(value?: string) {
  if (!value) return "Not available";
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? value
    : d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

// Lease kiti zala (%) aani kiti divas baki
function leaseProgress(start?: string, end?: string) {
  const s = new Date(start ?? "").getTime();
  const e = new Date(end ?? "").getTime();
  if (!(e > s)) return null;
  const now = Date.now();
  return {
    percent: Math.min(100, Math.max(0, ((now - s) / (e - s)) * 100)),
    daysLeft: Math.ceil((e - now) / 86_400_000),
  };
}

function verificationClass(value: string) {
  const v = value.toLowerCase();
  if (["verified", "completed", "done"].includes(v)) return "bg-emerald-100 text-emerald-800";
  if (["rejected", "failed"].includes(v)) return "bg-rose-100 text-rose-800";
  return "bg-amber-100 text-amber-900";
}

export default function ProfilePage() {
  const router = useRouter();
  const pathname = usePathname();

  const tenant = useTenantPortalStore((s) => s.tenant) as TenantProfile | null;
  const loading = useTenantPortalStore((s) => s.loading);
  const fetchPortalData = useTenantPortalStore((s) => s.fetchPortalData);

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [form, setForm] = useState<ProfileForm>(EMPTY_FORM);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    void fetchPortalData();
  }, [fetchPortalData]);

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
    if (!tenant) return setError("Tenant profile is unavailable.");
    const id = tenant.id ?? tenant._id;
    if (!id) return setError("Tenant ID is missing.");
    if (!form.name.trim()) return setError("Name is required.");
    if (!form.phone.trim()) return setError("Phone number is required.");

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const rawUser = localStorage.getItem("user");
      const storedUser = rawUser ? JSON.parse(rawUser) : {};
      const userId = storedUser.id || storedUser._id;
      const name = form.name.trim();
      const email = form.email.trim();

      await api.put(`/tenants/${id}`, {
        name,
        email,
        phone: form.phone.trim(),
        emergencyContact: form.emergencyContact.trim(),
      });
      if (userId) await api.patch("/auth/profile", { userId, name, email });
      localStorage.setItem("user", JSON.stringify({ ...storedUser, name, email }));

      await fetchPortalData(true);
      setEditing(false);
      setSuccess("Changes saved.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Profile could not be updated.");
    } finally {
      setSaving(false);
    }
  }

  function logout() {
    localStorage.removeItem("access_token");
    localStorage.removeItem("user");
    router.replace("/");
  }

  const isActive = (href: string) =>
    href === "/tenant-dashboard" ? pathname === href : !!pathname?.startsWith(href);

  const lease = leaseProgress(tenant?.moveInDate, tenant?.leaseEndDate);
  const verification = tenant?.policeVerification || "Pending";

  const initials =
    (tenant?.name ?? "").trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "T";
  const completion = Math.round(
    (FIELDS.filter((f) => String(tenant?.[f.key] ?? "").trim()).length / FIELDS.length) * 100,
  );

  let content;

  if (loading && !tenant) {
    content = (
      <div className="space-y-4">
        <Skeleton className="h-64 w-full rounded-3xl" />
        <Skeleton className="h-72 w-full rounded-2xl" />
      </div>
    );
  } else if (!tenant) {
    content = (
      <div className="py-24 text-center">
        <h1 className="text-xl font-semibold">We couldn’t load your profile</h1>
        <p className="mt-2 text-sm text-slate-600">Check your connection and try again.</p>
        <button
          onClick={() => void handleRefresh()}
          disabled={refreshing}
          className="mt-5 rounded-full bg-teal-900 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
        >
          {refreshing ? "Trying…" : "Try again"}
        </button>
      </div>
    );
  } else {
    content = (
      <>
        <section
          className="rounded-3xl border border-teal-100 bg-gradient-to-br from-teal-50 via-white to-emerald-50 p-5 text-slate-900 shadow-sm sm:p-7"
        >
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-4 sm:gap-5">
              <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-3xl bg-teal-100 text-2xl font-bold text-teal-800 ring-4 ring-white sm:h-24 sm:w-24 sm:text-3xl">
                {initials}
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
                  {tenant.name || "Tenant"}
                </h2>
                <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-600">
                  <Building2 className="h-4 w-4 shrink-0 text-teal-600" />
                  <span className="truncate">
                    {tenant.propertyName || "Property"} · {tenant.unit || "Unit"}
                  </span>
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold capitalize text-emerald-800 ring-1 ring-inset ring-emerald-200">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    {tenant.status || "Active"}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${verificationClass(verification)}`}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Police verification: {verification}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-end lg:flex-col lg:items-end">
              <div className="w-full rounded-2xl bg-white p-3.5 ring-1 ring-inset ring-slate-200 sm:w-64">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">Profile complete</span>
                  <span className="font-semibold text-teal-700">{completion}%</span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-teal-500 to-emerald-400"
                    style={{ width: `${completion}%` }}
                  />
                </div>
              </div>

              {!editing && (
                <button
                  type="button"
                  onClick={startEditing}
                  className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-teal-800"
                >
                  <Edit3 className="h-4 w-4" />
                  Edit profile
                </button>
              )}
            </div>
          </div>
        </section>

        {success && (
          <p role="status" className="rounded-xl bg-emerald-100 px-4 py-3 text-sm text-emerald-900">
            {success}
          </p>
        )}

        {/* Desktop: don column, mobile: ek column */}
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {/* Contact details */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">Contact details</h2>
              {!editing && (
                <button
                  onClick={startEditing}
                  className="rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold hover:bg-slate-50"
                >
                  Edit
                </button>
              )}
            </div>

            {editing ? (
              <form onSubmit={handleSubmit} className="mt-4 space-y-4">
                {error && (
                  <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800">
                    {error}
                  </p>
                )}
                {FIELDS.map((f) => (
                  <label key={f.key} className="block text-sm font-medium text-slate-700">
                    {f.label}
                    {f.required && <span className="text-rose-600"> *</span>}
                    <input
                      type={f.type}
                      autoComplete={f.auto}
                      value={form[f.key]}
                      onChange={(e) => setForm((c) => ({ ...c, [f.key]: e.target.value }))}
                      className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-3 text-slate-900 outline-none focus:border-teal-700 focus:ring-4 focus:ring-teal-700/15"
                    />
                  </label>
                ))}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={cancelEditing}
                    disabled={saving}
                    className="rounded-full px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 rounded-full bg-teal-900 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
                  >
                    {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                    {saving ? "Saving…" : "Save changes"}
                  </button>
                </div>
              </form>
            ) : (
              <dl className="mt-3 divide-y divide-slate-100">
                {FIELDS.map((f) => (
                  <div key={f.key} className="grid gap-1 py-3 sm:grid-cols-[11rem_1fr]">
                    <dt className="text-sm text-slate-500">{f.label}</dt>
                    <dd className="break-words text-sm font-medium">
                      {tenant[f.key] || <span className="text-slate-400">Not added</span>}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </section>

          {/* Lease ani rent */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <div>
              <p className="text-sm font-medium text-teal-800">
                {!lease
                  ? "Lease dates not available"
                  : lease.daysLeft > 0
                    ? `${lease.daysLeft} days until your lease ends`
                    : "Your lease end date has passed"}
              </p>
              <div
                role="progressbar"
                aria-label="Lease period elapsed"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(lease?.percent ?? 0)}
                className="mt-3 h-2 rounded-full bg-slate-100"
              >
                <div
                  className="h-full rounded-full bg-teal-600"
                  style={{ width: `${lease?.percent ?? 0}%` }}
                />
              </div>
              <div className="mt-2 flex justify-between text-xs text-slate-500">
                <span>Moved in {formatDate(tenant.moveInDate)}</span>
                <span>Ends {formatDate(tenant.leaseEndDate)}</span>
              </div>
            </div>

            <dl className="mt-8 grid grid-cols-2 gap-4 border-t border-slate-100 pt-5">
              {[
                ["Monthly rent", money(tenant.monthlyRent)],
                ["Security deposit", money(tenant.securityDeposit)],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-slate-500">{label}</dt>
                  <dd className="mt-1 text-2xl font-semibold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

        </div>

        <p className="text-sm text-slate-500">Contact your landlord to change rent or lease details.</p>
      </>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col border-r border-slate-200 bg-white p-4 lg:flex">
        <p className="px-3 py-2 text-lg font-semibold text-teal-950">RentalHub</p>
        <nav className="mt-4 flex-1 space-y-1" aria-label="Tenant navigation">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(item.href) ? "page" : undefined}
              className="flex items-center gap-3 rounded-full px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 aria-[current=page]:bg-teal-50 aria-[current=page]:text-teal-800"
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </Link>
          ))}
        </nav>
        <button onClick={logout} className="flex items-center gap-3 px-3 py-2 text-sm font-medium text-rose-700">
          <LogOut className="h-4 w-4" /> Log out
        </button>
      </aside>

      <main className="pb-24 lg:pb-10 lg:pl-60">
        <div className="mx-auto max-w-6xl space-y-4 px-4 py-5 lg:py-8">
          <div className="flex justify-end gap-2">
            <button
              onClick={() => void handleRefresh()}
              disabled={refreshing}
              className="inline-flex items-center gap-2 text-sm font-medium text-slate-600"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
          {content}
          <div className="flex justify-end">
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-red-600 hover:bg-red-50"
            >
              <LogOut className="h-4 w-4" /> Logout
            </button>
          </div>
        </div>
      </main>

      <nav
        className="fixed inset-x-0 bottom-0 grid grid-cols-5 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden"
        aria-label="Tenant navigation"
      >
        {NAV.filter((i) => i.mobile).map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive(item.href) ? "page" : undefined}
            className="flex flex-col items-center gap-1 py-2.5 text-[10px] font-semibold text-slate-500 aria-[current=page]:text-teal-800"
          >
            <item.icon className="h-5 w-5" />
            {item.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
