"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
    AlertCircle,
    CheckCircle2,
    ChevronRight,
    Eye,
    EyeOff,
    Lock,
    LogOut,
    Mail,
    Pencil,
    Plus,
    RefreshCw,
    Search,
    Shield,
    ShieldCheck,
    Trash2,
    User,
    UserCheck,
    UserMinus,
    Users,
    X,
} from "lucide-react";
import { api } from "@/lib/api-client";

type AdminUser = {
    _id: string;
    name: string;
    email: string;
    isActive: boolean;
    permissions?: string[];
};
type Filter = "all" | "active" | "inactive";
type CurrentUser = { name?: string; email?: string; role?: string };

const ADMIN_MODULES = [
    { key: "dashboard", label: "Dashboard" },
    { key: "properties", label: "Properties & Units" },
    { key: "tenants", label: "Tenants" },
    { key: "tenant-requests", label: "Tenant Requests" },
    { key: "leases", label: "Leases" },
    { key: "maintenance", label: "Maintenance" },
    { key: "documents", label: "Documents" },
    { key: "rent-payments", label: "Rent & Payments" },
    { key: "expenses", label: "Expenses" },
    { key: "billing&Invoice", label: "Billing & Invoices" },
    { key: "reports", label: "Reports & Analytics" },
    { key: "communication", label: "Communication" },
    { key: "staff-vendors", label: "Staff & Vendors" },
    { key: "settings", label: "Settings" },
] as const;

const ALL_PERMISSION_KEYS: string[] = ADMIN_MODULES.map((m) => m.key);

const EMPTY = { name: "", email: "", password: "", permissions: ALL_PERMISSION_KEYS };
const EMPTY_EDIT = { name: "", email: "", isActive: true, permissions: ALL_PERMISSION_KEYS };

const AVATAR_TONES = [
    "bg-indigo-50 text-indigo-700 ring-indigo-200/70",
    "bg-violet-50 text-violet-700 ring-violet-200/70",
    "bg-sky-50 text-sky-700 ring-sky-200/70",
    "bg-emerald-50 text-emerald-700 ring-emerald-200/70",
    "bg-amber-50 text-amber-700 ring-amber-200/70",
    "bg-rose-50 text-rose-700 ring-rose-200/70",
];

function getInitials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return "A";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getAvatarTone(seed: string): string {
    let hash = 0;
    for (let i = 0; i < seed.length; i++) {
        hash = (hash * 31 + seed.charCodeAt(i)) | 0;
    }
    return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

const focusRing =
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 focus-visible:ring-offset-1";

export default function SuperAdminDashboard() {
    const router = useRouter();
    const drawer = useRef<HTMLDialogElement>(null);
    const editDrawer = useRef<HTMLDialogElement>(null);

    const [admins, setAdmins] = useState<AdminUser[]>([]);
    const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
    const [form, setForm] = useState(EMPTY);
    const [editingAdmin, setEditingAdmin] = useState<AdminUser | null>(null);
    const [editForm, setEditForm] = useState(EMPTY_EDIT);
    const [showPassword, setShowPassword] = useState(false);

    const [error, setError] = useState("");
    const [drawerError, setDrawerError] = useState("");
    const [editError, setEditError] = useState("");
    const [notice, setNotice] = useState("");

    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [busy, setBusy] = useState("");
    const [confirmId, setConfirmId] = useState("");
    const [query, setQuery] = useState("");
    const [filter, setFilter] = useState<Filter>("all");

    const showNotice = useCallback((message: string) => {
        setNotice(message);
        window.setTimeout(() => {
            setNotice((prev) => (prev === message ? "" : prev));
        }, 3200);
    }, []);

    const loadAdmins = useCallback(async (isRefresh = false) => {
        if (isRefresh) setRefreshing(true);
        try {
            const data = await api.get<AdminUser[]>("/users/admins");
            setAdmins(Array.isArray(data) ? data : []);
            setError("");
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : "Failed to load admins");
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        void Promise.resolve().then(() => {
            try {
                const raw = localStorage.getItem("user");
                if (raw) setCurrentUser(JSON.parse(raw) as CurrentUser);
            } catch {
                // ignore malformed localStorage
            }
            void loadAdmins();
        });
    }, [loadAdmins]);

    const run = async (
        key: string,
        action: () => Promise<void>,
        fallback: string,
        target: "page" | "drawer" = "page",
    ) => {
        setBusy(key);
        if (target === "drawer") setDrawerError("");
        else setError("");
        try {
            await action();
            await loadAdmins();
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : fallback;
            if (target === "drawer") setDrawerError(message);
            else setError(message);
        } finally {
            setBusy("");
        }
    };

    const handleCreate = (e: FormEvent) => {
        e.preventDefault();
        void run(
            "create",
            async () => {
                await api.post("/users/admins", form);
                const createdName = form.name.trim();
                setForm(EMPTY);
                setShowPassword(false);
                drawer.current?.close();
                showNotice(`${createdName || "Admin"} added successfully.`);
            },
            "Failed to add admin",
            "drawer",
        );
    };

    const openEditDrawer = (admin: AdminUser) => {
        setEditError("");
        setEditingAdmin(admin);
        setEditForm({
            name: admin.name,
            email: admin.email,
            isActive: admin.isActive,
            permissions: Array.isArray(admin.permissions)
                ? [...admin.permissions]
                : [...ALL_PERMISSION_KEYS],
        });
        editDrawer.current?.showModal();
    };

    const closeEditDrawer = () => {
        setEditError("");
        setEditingAdmin(null);
        editDrawer.current?.close();
    };

    const handleUpdate = async (e: FormEvent) => {
        e.preventDefault();
        if (!editingAdmin) return;
        setBusy("edit");
        setEditError("");
        try {
            await api.patch(`/users/admins/${editingAdmin._id}`, {
                name: editForm.name.trim(),
                email: editForm.email.trim(),
                isActive: editForm.isActive,
                permissions: editForm.permissions,
            });
            const updatedName = editForm.name.trim() || editingAdmin.name;
            await loadAdmins();
            closeEditDrawer();
            showNotice(`${updatedName} updated successfully.`);
        } catch (err: unknown) {
            setEditError(err instanceof Error ? err.message : "Failed to update admin");
        } finally {
            setBusy("");
        }
    };

    const toggleFormPermission = (key: string) => {
        setForm((prev) => ({
            ...prev,
            permissions: prev.permissions.includes(key)
                ? prev.permissions.filter((k) => k !== key)
                : [...prev.permissions, key],
        }));
    };

    const toggleEditPermission = (key: string) => {
        setEditForm((prev) => ({
            ...prev,
            permissions: prev.permissions.includes(key)
                ? prev.permissions.filter((k) => k !== key)
                : [...prev.permissions, key],
        }));
    };

    const activeCount = useMemo(() => admins.filter((a) => a.isActive).length, [admins]);
    const inactiveCount = admins.length - activeCount;
    const activeRate = admins.length > 0 ? Math.round((activeCount / admins.length) * 100) : 0;

    const tabs: { id: Filter; label: string; count: number }[] = [
        { id: "all", label: "All", count: admins.length },
        { id: "active", label: "Active", count: activeCount },
        { id: "inactive", label: "Inactive", count: inactiveCount },
    ];

    const visible = useMemo(() => {
        const q = query.trim().toLowerCase();
        return admins.filter(
            (a) =>
                (filter === "all" || a.isActive === (filter === "active")) &&
                `${a.name} ${a.email}`.toLowerCase().includes(q),
        );
    }, [admins, filter, query]);

    const logout = () => {
        localStorage.removeItem("access_token");
        localStorage.removeItem("user");
        router.push("/login");
    };

    const openDrawer = () => {
        setDrawerError("");
        setForm(EMPTY);
        setShowPassword(false);
        drawer.current?.showModal();
    };

    const closeDrawer = () => {
        setDrawerError("");
        drawer.current?.close();
    };

    return (
        <div className="flex min-h-screen flex-col bg-[#FAFAFB] text-slate-900 md:flex-row">
            {/* Sidebar */}
            <aside className="flex items-center justify-between gap-4 border-b border-slate-200/80 bg-white px-4 py-3 md:sticky md:top-0 md:h-screen md:w-64 md:shrink-0 md:flex-col md:items-stretch md:justify-start md:border-b-0 md:border-r md:px-4 md:py-5">
                <div className="flex items-center gap-2.5">
                    <span
                        aria-hidden="true"
                        className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-xs"
                    >
                        <ShieldCheck className="h-4 w-4" />
                    </span>
                    <div className="leading-tight">
                        <p className="text-sm font-semibold tracking-tight text-slate-900">RentalHub</p>
                        <p className="text-[11px] font-medium text-slate-500">Super Admin</p>
                    </div>
                </div>

                <div className="hidden md:mt-7 md:block">
                    <p className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Workspace
                    </p>
                    <nav className="mt-2 space-y-1">
                        <span
                            aria-current="page"
                            className="flex items-center justify-between rounded-lg bg-indigo-50/80 px-2.5 py-2 text-sm font-medium text-indigo-700 ring-1 ring-inset ring-indigo-200/60"
                        >
                            <span className="flex items-center gap-2.5">
                                <Users className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                                Admins
                            </span>
                            <span className="rounded-md bg-white px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-indigo-700 shadow-2xs ring-1 ring-indigo-100">
                                {loading ? "–" : admins.length}
                            </span>
                        </span>
                    </nav>
                </div>

                {/* Footer profile */}
                <div className="flex items-center gap-2 md:mt-auto md:flex-col md:items-stretch md:gap-2 md:border-t md:border-slate-100 md:pt-4">
                    <div className="hidden items-center gap-2.5 rounded-lg px-1.5 py-1 md:flex">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-slate-900 text-xs font-semibold text-white">
                            {getInitials(currentUser?.name || "Super Admin")}
                        </span>
                        <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold text-slate-900">
                                {currentUser?.name || "Super Admin"}
                            </p>
                            <p className="truncate text-[11px] text-slate-500">
                                {currentUser?.email || "superadmin"}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={logout}
                        className={`inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 md:w-full md:py-2 ${focusRing}`}
                    >
                        <LogOut className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                        <span>Log out</span>
                    </button>
                </div>
            </aside>

            {/* Main content */}
            <div className="flex min-w-0 flex-1 flex-col">
                {/* Sticky top bar */}
                <header className="sticky top-0 z-10 flex h-14 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/85 px-4 backdrop-blur-md md:px-8">
                    <div className="flex items-center gap-1.5 text-sm">
                        <span className="text-slate-500">Console</span>
                        <ChevronRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                        <span className="font-medium text-slate-900">Admins</span>
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => void loadAdmins(true)}
                            disabled={refreshing || loading}
                            aria-label="Refresh admins"
                            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:opacity-50 ${focusRing}`}
                        >
                            <RefreshCw
                                className={`h-3.5 w-3.5 text-slate-500 ${refreshing ? "animate-spin" : ""}`}
                                aria-hidden="true"
                            />
                            <span className="hidden sm:inline">Refresh</span>
                        </button>
                        <button
                            type="button"
                            onClick={openDrawer}
                            className={`inline-flex h-8 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-medium text-white shadow-xs transition hover:bg-indigo-700 ${focusRing}`}
                        >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Add admin</span>
                        </button>
                    </div>
                </header>

                <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 md:px-8 md:py-8">
                    {/* Page heading */}
                    <div className="flex flex-wrap items-end justify-between gap-4">
                        <div>
                            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                                Admin Management
                            </h1>
                            <p className="mt-1 text-sm text-slate-500">
                                Click any administrator row to edit their details and control panel permissions.
                            </p>
                        </div>
                        {!loading && admins.length > 0 && (
                            <div className="inline-flex items-center gap-2 rounded-full border border-slate-200/80 bg-white px-3 py-1 text-xs font-medium text-slate-600 shadow-2xs">
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                                <span className="tabular-nums">{activeRate}% active</span>
                            </div>
                        )}
                    </div>

                    {/* Alerts */}
                    {error && (
                        <div
                            role="alert"
                            className="flex items-start gap-2.5 rounded-xl border border-red-200/90 bg-red-50/80 px-4 py-3 text-sm text-red-700"
                        >
                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" aria-hidden="true" />
                            <span className="flex-1">{error}</span>
                            <button
                                type="button"
                                onClick={() => setError("")}
                                aria-label="Dismiss error"
                                className="rounded p-0.5 text-red-500 hover:bg-red-100"
                            >
                                <X className="h-3.5 w-3.5" />
                            </button>
                        </div>
                    )}

                    {notice && (
                        <div
                            role="status"
                            className="flex items-center gap-2.5 rounded-xl border border-emerald-200/90 bg-emerald-50/80 px-4 py-3 text-sm font-medium text-emerald-800"
                        >
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                            <span>{notice}</span>
                        </div>
                    )}

                    {/* KPI cards */}
                    <section aria-label="Summary metrics" className="grid gap-4 sm:grid-cols-3">
                        <MetricCard
                            label="Total admins"
                            value={loading ? null : admins.length}
                            caption="Provisioned accounts"
                            icon={<Users className="h-4 w-4 text-indigo-600" aria-hidden="true" />}
                            iconBg="bg-indigo-50 ring-indigo-100"
                        />
                        <MetricCard
                            label="Active"
                            value={loading ? null : activeCount}
                            caption={loading ? "Loading…" : `${activeRate}% of total`}
                            icon={<UserCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />}
                            iconBg="bg-emerald-50 ring-emerald-100"
                            progress={loading ? undefined : activeRate}
                        />
                        <MetricCard
                            label="Inactive"
                            value={loading ? null : inactiveCount}
                            caption="Suspended access"
                            icon={<UserMinus className="h-4 w-4 text-amber-600" aria-hidden="true" />}
                            iconBg="bg-amber-50 ring-amber-100"
                        />
                    </section>

                    {/* Data table card */}
                    <section className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-2xs">
                        {/* Toolbar */}
                        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
                            <div
                                role="tablist"
                                aria-label="Filter admins by status"
                                className="inline-flex w-fit rounded-lg bg-slate-100/90 p-1"
                            >
                                {tabs.map((t) => {
                                    const active = filter === t.id;
                                    return (
                                        <button
                                            key={t.id}
                                            type="button"
                                            role="tab"
                                            aria-selected={active}
                                            onClick={() => setFilter(t.id)}
                                            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${focusRing} ${
                                                active
                                                    ? "bg-white text-slate-900 shadow-2xs"
                                                    : "text-slate-500 hover:text-slate-800"
                                            }`}
                                        >
                                            <span>{t.label}</span>
                                            <span
                                                className={`rounded px-1.5 py-0.2 text-[10px] font-semibold tabular-nums ${
                                                    active
                                                        ? "bg-indigo-50 text-indigo-700"
                                                        : "bg-slate-200/70 text-slate-600"
                                                }`}
                                            >
                                                {loading ? "–" : t.count}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>

                            <div className="relative w-full sm:w-72">
                                <Search
                                    className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                                    aria-hidden="true"
                                />
                                <input
                                    type="search"
                                    aria-label="Search admins"
                                    placeholder="Search name or email…"
                                    value={query}
                                    onChange={(e) => setQuery(e.target.value)}
                                    className={`h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 transition hover:border-slate-300 ${focusRing}`}
                                />
                                {query && (
                                    <button
                                        type="button"
                                        onClick={() => setQuery("")}
                                        aria-label="Clear search"
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                                    >
                                        <X className="h-3.5 w-3.5" />
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* Table */}
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[44rem] text-sm">
                                <thead>
                                    <tr className="border-b border-slate-100 bg-slate-50/70 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                        <th className="px-5 py-3">Administrator</th>
                                        <th className="px-5 py-3">Access</th>
                                        <th className="px-5 py-3">Status</th>
                                        <th className="px-5 py-3 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {loading ? (
                                        Array.from({ length: 3 }).map((_, idx) => (
                                            <tr key={idx} className="animate-pulse">
                                                <td className="px-5 py-4">
                                                    <div className="flex items-center gap-3">
                                                        <div className="h-9 w-9 rounded-full bg-slate-200/70" />
                                                        <div className="space-y-2">
                                                            <div className="h-3.5 w-32 rounded bg-slate-200/70" />
                                                            <div className="h-3 w-44 rounded bg-slate-100" />
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-5 py-4">
                                                    <div className="h-5 w-24 rounded-md bg-slate-100" />
                                                </td>
                                                <td className="px-5 py-4">
                                                    <div className="h-5 w-16 rounded-full bg-slate-100" />
                                                </td>
                                                <td className="px-5 py-4 text-right">
                                                    <div className="ml-auto h-7 w-40 rounded-lg bg-slate-100" />
                                                </td>
                                            </tr>
                                        ))
                                    ) : visible.length === 0 ? (
                                        <tr>
                                            <td colSpan={4} className="px-5 py-14 text-center">
                                                <div className="mx-auto flex max-w-sm flex-col items-center">
                                                    <span className="grid h-11 w-11 place-items-center rounded-xl border border-slate-200 bg-slate-50 text-slate-400">
                                                        <Users className="h-5 w-5" aria-hidden="true" />
                                                    </span>
                                                    <p className="mt-3 text-sm font-semibold text-slate-900">
                                                        {admins.length === 0
                                                            ? "No admins yet"
                                                            : "No matching admins"}
                                                    </p>
                                                    <p className="mt-1 text-xs text-slate-500">
                                                        {admins.length === 0
                                                            ? "Create your first admin account to delegate property management."
                                                            : "Try adjusting your search query or status filter."}
                                                    </p>
                                                    {admins.length === 0 ? (
                                                        <button
                                                            type="button"
                                                            onClick={openDrawer}
                                                            className={`mt-4 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white shadow-xs transition hover:bg-indigo-700 ${focusRing}`}
                                                        >
                                                            <Plus className="h-3.5 w-3.5" />
                                                            Add admin
                                                        </button>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setQuery("");
                                                                setFilter("all");
                                                            }}
                                                            className={`mt-4 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 ${focusRing}`}
                                                        >
                                                            Clear filters
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ) : (
                                        visible.map((a) => {
                                            const isBusy = busy === a._id;
                                            const isConfirming = confirmId === a._id;
                                            const permCount = Array.isArray(a.permissions)
                                                ? a.permissions.length
                                                : ALL_PERMISSION_KEYS.length;
                                            return (
                                                <tr
                                                    key={a._id}
                                                    onClick={() => openEditDrawer(a)}
                                                    className="cursor-pointer transition-colors hover:bg-slate-50/80"
                                                >
                                                    <td className="px-5 py-3.5">
                                                        <div className="flex items-center gap-3">
                                                            <span
                                                                aria-hidden="true"
                                                                className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-semibold ring-1 ring-inset ${getAvatarTone(
                                                                    a.email || a.name,
                                                                )}`}
                                                            >
                                                                {getInitials(a.name)}
                                                            </span>
                                                            <div className="min-w-0">
                                                                <p className="truncate font-medium text-slate-900">
                                                                    {a.name}
                                                                </p>
                                                                <p className="truncate text-xs text-slate-500">
                                                                    {a.email}
                                                                </p>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="px-5 py-3.5">
                                                        <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200/80 bg-slate-50 px-2 py-0.5 text-xs font-medium tabular-nums text-slate-600">
                                                            <Shield className="h-3 w-3 text-indigo-500" aria-hidden="true" />
                                                            {permCount} / {ALL_PERMISSION_KEYS.length} modules
                                                        </span>
                                                    </td>
                                                    <td className="px-5 py-3.5">
                                                        <span
                                                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
                                                                a.isActive
                                                                    ? "bg-emerald-50 text-emerald-700 ring-emerald-200/80"
                                                                    : "bg-amber-50 text-amber-700 ring-amber-200/80"
                                                            }`}
                                                        >
                                                            <span
                                                                aria-hidden="true"
                                                                className={`h-1.5 w-1.5 rounded-full ${
                                                                    a.isActive ? "bg-emerald-500" : "bg-amber-500"
                                                                }`}
                                                            />
                                                            {a.isActive ? "Active" : "Inactive"}
                                                        </span>
                                                    </td>
                                                    <td
                                                        onClick={(e) => e.stopPropagation()}
                                                        className="whitespace-nowrap px-5 py-3.5 text-right"
                                                    >
                                                        <div className="inline-flex items-center gap-1.5">
                                                            {isConfirming ? (
                                                                <>
                                                                    <button
                                                                        type="button"
                                                                        disabled={!!busy}
                                                                        onClick={() => {
                                                                            setConfirmId("");
                                                                            void run(
                                                                                a._id,
                                                                                async () => {
                                                                                    await api.delete(`/users/admins/${a._id}`);
                                                                                    showNotice(`${a.name} removed.`);
                                                                                },
                                                                                "Failed to delete admin",
                                                                            );
                                                                        }}
                                                                        className={`rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-medium text-white shadow-2xs transition hover:bg-red-700 disabled:opacity-50 ${focusRing}`}
                                                                    >
                                                                        Confirm
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setConfirmId("")}
                                                                        className={`rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 ${focusRing}`}
                                                                    >
                                                                        Cancel
                                                                    </button>
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <button
                                                                        type="button"
                                                                        disabled={!!busy}
                                                                        aria-label={`Edit ${a.name}`}
                                                                        onClick={() => openEditDrawer(a)}
                                                                        className={`inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50 ${focusRing}`}
                                                                    >
                                                                        <Pencil className="h-3 w-3 text-slate-500" aria-hidden="true" />
                                                                        Edit
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        disabled={!!busy}
                                                                        onClick={() =>
                                                                            void run(
                                                                                a._id,
                                                                                async () => {
                                                                                    await api.patch(`/users/admins/${a._id}/status`, {
                                                                                        isActive: !a.isActive,
                                                                                    });
                                                                                    showNotice(
                                                                                        `${a.name} ${a.isActive ? "deactivated" : "activated"}.`,
                                                                                    );
                                                                                },
                                                                                "Failed to update status",
                                                                            )
                                                                        }
                                                                        className={`rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50 ${focusRing}`}
                                                                    >
                                                                        {isBusy
                                                                            ? "Saving…"
                                                                            : a.isActive
                                                                              ? "Deactivate"
                                                                              : "Activate"}
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        disabled={!!busy}
                                                                        aria-label={`Delete ${a.name}`}
                                                                        onClick={() => setConfirmId(a._id)}
                                                                        className={`inline-flex items-center justify-center rounded-lg border border-transparent p-1.5 text-slate-400 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 ${focusRing}`}
                                                                    >
                                                                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                                                    </button>
                                                                </>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {/* Table footer */}
                        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/40 px-5 py-3 text-xs text-slate-500">
                            <span>
                                {loading
                                    ? "Loading administrators…"
                                    : `Showing ${visible.length} of ${admins.length} ${
                                          admins.length === 1 ? "admin" : "admins"
                                      }`}
                            </span>
                            {query || filter !== "all" ? (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setQuery("");
                                        setFilter("all");
                                    }}
                                    className="font-medium text-indigo-600 hover:text-indigo-700"
                                >
                                    Reset view
                                </button>
                            ) : null}
                        </div>
                    </section>
                </main>
            </div>

            {/* Slide-over drawer for creating an admin */}
            <dialog
                ref={drawer}
                aria-labelledby="add-admin-title"
                className="fixed inset-y-0 left-auto right-0 m-0 h-full max-h-none w-full max-w-md border-l border-slate-200 bg-white p-0 shadow-2xl backdrop:bg-slate-950/35 backdrop:backdrop-blur-[2px]"
            >
                <form onSubmit={handleCreate} className="flex h-full flex-col">
                    <div className="flex items-start justify-between border-b border-slate-200/80 px-6 py-5">
                        <div>
                            <h2 id="add-admin-title" className="text-base font-semibold text-slate-900">
                                Add administrator
                            </h2>
                            <p className="mt-0.5 text-xs text-slate-500">
                                New admins get isolated access to their own properties and tenants.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={closeDrawer}
                            aria-label="Close drawer"
                            className={`rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 ${focusRing}`}
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>

                    <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
                        {drawerError && (
                            <div
                                role="alert"
                                className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700"
                            >
                                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-500" />
                                <span>{drawerError}</span>
                            </div>
                        )}

                        <label className="block space-y-1.5">
                            <span className="text-xs font-medium text-slate-700">Full name</span>
                            <div className="relative">
                                <User
                                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                                    aria-hidden="true"
                                />
                                <input
                                    required
                                    type="text"
                                    autoComplete="off"
                                    placeholder="e.g. Rohan Patil"
                                    value={form.name}
                                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                                    className={`h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 transition hover:border-slate-300 ${focusRing}`}
                                />
                            </div>
                        </label>

                        <label className="block space-y-1.5">
                            <span className="text-xs font-medium text-slate-700">Email address</span>
                            <div className="relative">
                                <Mail
                                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                                    aria-hidden="true"
                                />
                                <input
                                    required
                                    type="email"
                                    autoComplete="off"
                                    placeholder="admin@company.com"
                                    value={form.email}
                                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                                    className={`h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 transition hover:border-slate-300 ${focusRing}`}
                                />
                            </div>
                        </label>

                        <label className="block space-y-1.5">
                            <span className="text-xs font-medium text-slate-700">Temporary password</span>
                            <div className="relative">
                                <Lock
                                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                                    aria-hidden="true"
                                />
                                <input
                                    required
                                    type={showPassword ? "text" : "password"}
                                    minLength={6}
                                    autoComplete="new-password"
                                    placeholder="Minimum 6 characters"
                                    value={form.password}
                                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                                    className={`h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-10 text-sm text-slate-900 placeholder:text-slate-400 transition hover:border-slate-300 ${focusRing}`}
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword((v) => !v)}
                                    aria-label={showPassword ? "Hide password" : "Show password"}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                                >
                                    {showPassword ? (
                                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                                    ) : (
                                        <Eye className="h-4 w-4" aria-hidden="true" />
                                    )}
                                </button>
                            </div>
                            <p className="text-[11px] text-slate-500">
                                At least 6 characters. Share this securely with the new admin.
                            </p>
                        </label>

                        <PermissionsPicker
                            selected={form.permissions}
                            onToggle={toggleFormPermission}
                            onSelectAll={() =>
                                setForm((prev) => ({ ...prev, permissions: [...ALL_PERMISSION_KEYS] }))
                            }
                            onClearAll={() => setForm((prev) => ({ ...prev, permissions: [] }))}
                        />
                    </div>

                    <div className="flex items-center justify-end gap-2 border-t border-slate-200/80 bg-slate-50/60 px-6 py-4">
                        <button
                            type="button"
                            onClick={closeDrawer}
                            className={`h-9 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 ${focusRing}`}
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={busy === "create"}
                            className={`inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-4 text-xs font-medium text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-50 ${focusRing}`}
                        >
                            {busy === "create" ? (
                                <>
                                    <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                    Adding…
                                </>
                            ) : (
                                <>
                                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                    Add admin
                                </>
                            )}
                        </button>
                    </div>
                </form>
            </dialog>

            {/* Slide-over drawer for editing an admin & permissions */}
            <dialog
                ref={editDrawer}
                aria-labelledby="edit-admin-title"
                className="fixed inset-y-0 left-auto right-0 m-0 h-full max-h-none w-full max-w-md border-l border-slate-200 bg-white p-0 shadow-2xl backdrop:bg-slate-950/35 backdrop:backdrop-blur-[2px]"
            >
                <form onSubmit={handleUpdate} className="flex h-full flex-col">
                    <div className="flex items-start justify-between border-b border-slate-200/80 px-6 py-5">
                        <div>
                            <h2 id="edit-admin-title" className="text-base font-semibold text-slate-900">
                                Edit administrator
                            </h2>
                            <p className="mt-0.5 text-xs text-slate-500">
                                Update profile details, account status, and admin panel permissions.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={closeEditDrawer}
                            aria-label="Close edit drawer"
                            className={`rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 ${focusRing}`}
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>

                    <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
                        {editError && (
                            <div
                                role="alert"
                                className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700"
                            >
                                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-500" />
                                <span>{editError}</span>
                            </div>
                        )}

                        <label className="block space-y-1.5">
                            <span className="text-xs font-medium text-slate-700">Full name</span>
                            <div className="relative">
                                <User
                                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                                    aria-hidden="true"
                                />
                                <input
                                    required
                                    type="text"
                                    value={editForm.name}
                                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                                    className={`h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 transition hover:border-slate-300 ${focusRing}`}
                                />
                            </div>
                        </label>

                        <label className="block space-y-1.5">
                            <span className="text-xs font-medium text-slate-700">Email address</span>
                            <div className="relative">
                                <Mail
                                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                                    aria-hidden="true"
                                />
                                <input
                                    required
                                    type="email"
                                    value={editForm.email}
                                    onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                                    className={`h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 transition hover:border-slate-300 ${focusRing}`}
                                />
                            </div>
                        </label>

                        <div className="flex items-center justify-between rounded-lg border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5">
                            <div>
                                <p className="text-xs font-medium text-slate-900">Account status</p>
                                <p className="text-[11px] text-slate-500">
                                    {editForm.isActive ? "Admin can sign in" : "Admin sign-in is blocked"}
                                </p>
                            </div>
                            <button
                                type="button"
                                role="switch"
                                aria-checked={editForm.isActive}
                                onClick={() => setEditForm((prev) => ({ ...prev, isActive: !prev.isActive }))}
                                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${focusRing} ${
                                    editForm.isActive ? "bg-emerald-500" : "bg-slate-300"
                                }`}
                            >
                                <span
                                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                                        editForm.isActive ? "translate-x-6" : "translate-x-1"
                                    }`}
                                />
                            </button>
                        </div>

                        <PermissionsPicker
                            selected={editForm.permissions}
                            onToggle={toggleEditPermission}
                            onSelectAll={() =>
                                setEditForm((prev) => ({ ...prev, permissions: [...ALL_PERMISSION_KEYS] }))
                            }
                            onClearAll={() => setEditForm((prev) => ({ ...prev, permissions: [] }))}
                        />
                    </div>

                    <div className="flex items-center justify-end gap-2 border-t border-slate-200/80 bg-slate-50/60 px-6 py-4">
                        <button
                            type="button"
                            onClick={closeEditDrawer}
                            className={`h-9 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 ${focusRing}`}
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={busy === "edit"}
                            className={`inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-4 text-xs font-medium text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-50 ${focusRing}`}
                        >
                            {busy === "edit" ? (
                                <>
                                    <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                    Saving…
                                </>
                            ) : (
                                "Save changes"
                            )}
                        </button>
                    </div>
                </form>
            </dialog>
        </div>
    );
}

function PermissionsPicker({
    selected,
    onToggle,
    onSelectAll,
    onClearAll,
}: {
    selected: string[];
    onToggle: (key: string) => void;
    onSelectAll: () => void;
    onClearAll: () => void;
}) {
    return (
        <div className="space-y-2.5 border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between">
                <div>
                    <p className="text-xs font-semibold text-slate-900">Admin panel access</p>
                    <p className="text-[11px] tabular-nums text-slate-500">
                        {selected.length} of {ALL_PERMISSION_KEYS.length} modules enabled
                    </p>
                </div>
                <div className="flex items-center gap-2 text-[11px] font-medium">
                    <button type="button" onClick={onSelectAll} className="text-indigo-600 hover:text-indigo-700">
                        Select all
                    </button>
                    <span className="text-slate-300">|</span>
                    <button type="button" onClick={onClearAll} className="text-slate-500 hover:text-slate-700">
                        Clear
                    </button>
                </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
                {ADMIN_MODULES.map((mod) => {
                    const checked = selected.includes(mod.key);
                    return (
                        <label
                            key={mod.key}
                            className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium transition ${
                                checked
                                    ? "border-indigo-200 bg-indigo-50/60 text-indigo-800"
                                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                            }`}
                        >
                            <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => onToggle(mod.key)}
                                className="h-3.5 w-3.5 rounded border-slate-300 accent-indigo-600"
                            />
                            <span className="truncate">{mod.label}</span>
                        </label>
                    );
                })}
            </div>
        </div>
    );
}

function MetricCard({
    label,
    value,
    caption,
    icon,
    iconBg,
    progress,
}: {
    label: string;
    value: number | null;
    caption: string;
    icon: React.ReactNode;
    iconBg: string;
    progress?: number;
}) {
    return (
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-2xs transition hover:border-slate-300/80">
            <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-500">{label}</p>
                <span className={`grid h-8 w-8 place-items-center rounded-lg ring-1 ring-inset ${iconBg}`}>
                    {icon}
                </span>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
                {value === null ? (
                    <div className="h-8 w-14 animate-pulse rounded-md bg-slate-200/70" />
                ) : (
                    <p className="text-3xl font-semibold tracking-tight tabular-nums text-slate-900">
                        {value}
                    </p>
                )}
            </div>
            {progress !== undefined ? (
                <div className="mt-3 space-y-1.5">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                            className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                            style={{ width: `${progress}%` }}
                        />
                    </div>
                    <p className="text-[11px] text-slate-500">{caption}</p>
                </div>
            ) : (
                <p className="mt-2 text-[11px] text-slate-500">{caption}</p>
            )}
        </div>
    );
}
