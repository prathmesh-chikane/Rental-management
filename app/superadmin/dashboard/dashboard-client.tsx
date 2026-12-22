"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api-client";

type AdminUser = { _id: string; name: string; email: string; isActive: boolean };
type Filter = "all" | "active" | "inactive";

const EMPTY = { name: "", email: "", password: "" };
const FIELDS = [
    { key: "name", label: "Full name", type: "text" },
    { key: "email", label: "Email", type: "email" },
    { key: "password", label: "Temporary password", type: "password" },
] as const;

const focus = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500";
const btn = `rounded-md px-3 py-1.5 text-sm font-medium transition-colors disabled:opacity-50 ${focus}`;

export default function SuperAdminDashboard() {
    const router = useRouter();
    const drawer = useRef<HTMLDialogElement>(null);
    const [admins, setAdmins] = useState<AdminUser[]>([]);
    const [form, setForm] = useState(EMPTY);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState("");
    const [confirmId, setConfirmId] = useState("");
    const [query, setQuery] = useState("");
    const [filter, setFilter] = useState<Filter>("all");

    const loadAdmins = useCallback(async () => {
        try {
            const data = await api.get<AdminUser[]>("/users/admins");
            setAdmins(Array.isArray(data) ? data : []);
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : "Failed to load admins");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void Promise.resolve().then(() => loadAdmins());
    }, [loadAdmins]);

    // Shared wrapper: blocks double clicks and surfaces failures.
    const run = async (key: string, action: () => Promise<unknown>, fallback: string) => {
        setBusy(key);
        setError("");
        try {
            await action();
            await loadAdmins();
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : fallback);
        } finally {
            setBusy("");
        }
    };

    const handleCreate = (e: FormEvent) => {
        e.preventDefault();
        void run("create", async () => {
            await api.post("/users/admins", form);
            setForm(EMPTY);
            drawer.current?.close();
        }, "Failed to add admin");
    };

    const activeCount = admins.filter((a) => a.isActive).length;
    const tabs: { id: Filter; label: string; count: number }[] = [
        { id: "all", label: "All admins", count: admins.length },
        { id: "active", label: "Active", count: activeCount },
        { id: "inactive", label: "Inactive", count: admins.length - activeCount },
    ];
    const q = query.trim().toLowerCase();
    const visible = admins.filter(
        (a) =>
            (filter === "all" || a.isActive === (filter === "active")) &&
            `${a.name} ${a.email}`.toLowerCase().includes(q),
    );

    const logout = () => { localStorage.clear(); router.push("/login"); };
    const openDrawer = () => { setError(""); drawer.current?.showModal(); };
    const stats = [
        { label: "Total admins", value: admins.length, note: "All accounts" },
        { label: "Active", value: activeCount, note: "Status: active" },
        { label: "Inactive", value: admins.length - activeCount, note: "Status: inactive" },
    ];
    const alert = error && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">{error}</p>
    );
    const primary = `${btn} bg-indigo-600 text-white shadow-sm hover:bg-indigo-700`;
    const outline = `${btn} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`;

    return (
        <div className="min-h-screen bg-slate-50 text-slate-900 md:flex">
            <aside className="flex items-center justify-between gap-4 border-b border-slate-200 bg-white p-4 md:sticky md:top-0 md:h-screen md:w-60 md:flex-col md:items-stretch md:justify-start md:border-b-0 md:border-r">
                <div className="flex items-center gap-2.5 font-semibold">
                    <span aria-hidden className="grid h-8 w-8 place-items-center rounded-lg bg-indigo-600 text-sm text-white">SA</span>
                    Super Admin
                </div>
                <nav className="md:mt-4">
                    <span aria-current="page" className="block rounded-lg bg-indigo-50 px-3 py-2 text-sm font-medium text-indigo-700">Admins</span>
                </nav>
                <button onClick={logout} className={`${outline} md:mt-auto`}>Log out</button>
            </aside>

            <main className="min-w-0 flex-1 space-y-6 p-4 md:p-8">
                <div className="mx-auto max-w-6xl space-y-6">
                    <header className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h1 className="text-2xl font-semibold tracking-tight">Admins</h1>
                            <p className="text-sm text-slate-500">Manage who has admin access.</p>
                        </div>
                        <button onClick={openDrawer} className={primary}>Add admin</button>
                    </header>

                    <div className="grid gap-4 sm:grid-cols-3">
                        {stats.map((s) => (
                            <div key={s.label} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                                <p className="text-sm text-slate-500">{s.label}</p>
                                <p className="mt-2 text-3xl font-semibold tabular-nums">{loading ? "–" : s.value}</p>
                                <p className="mt-1 text-xs text-slate-400">{s.note}</p>
                            </div>
                        ))}
                    </div>

                    {alert}

                    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
                            <div className="flex rounded-lg bg-slate-100 p-1">
                                {tabs.map((t) => (
                                    <button key={t.id} onClick={() => setFilter(t.id)} aria-pressed={filter === t.id}
                                        className={`${btn} ${filter === t.id ? "bg-white shadow-sm" : "text-slate-500"}`}>
                                        {t.id === "all" ? "All" : t.label}
                                    </button>
                                ))}
                            </div>
                            <input type="search" aria-label="Search admins" placeholder="Search by name or email" value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                className={`w-full rounded-lg border border-slate-200 px-3 py-2 text-sm sm:w-72 ${focus}`} />
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[36rem] text-sm">
                                <thead className="bg-slate-50 text-left text-slate-500">
                                    <tr>
                                        <th className="px-5 py-3 font-medium">Admin</th>
                                        <th className="px-5 py-3 font-medium">Status</th>
                                        <th className="px-5 py-3 text-right font-medium">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {visible.map((a) => (
                                        <tr key={a._id} className="hover:bg-slate-50">
                                            <td className="px-5 py-3">
                                                <div className="flex items-center gap-3">
                                                    <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-indigo-100 font-semibold text-indigo-700">{a.name.charAt(0).toUpperCase()}</span>
                                                    <div>
                                                        <p className="font-medium">{a.name}</p>
                                                        <p className="text-slate-500">{a.email}</p>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-5 py-3">
                                                <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${a.isActive ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
                                                    {a.isActive ? "Active" : "Inactive"}
                                                </span>
                                            </td>
                                            <td className="whitespace-nowrap px-5 py-3 text-right">
                                                <div className="inline-flex gap-2">
                                                    {confirmId === a._id ? (
                                                        <>
                                                            <button disabled={!!busy} className={`${btn} bg-red-600 text-white`}
                                                                onClick={() => { setConfirmId(""); void run(a._id, () => api.delete(`/users/admins/${a._id}`), "Failed to delete admin"); }}>
                                                                Confirm delete
                                                            </button>
                                                            <button onClick={() => setConfirmId("")} className={outline}>Cancel</button>
                                                        </>
                                                    ) : (
                                                        <>
                                                            <button disabled={!!busy} className={outline}
                                                                onClick={() => void run(a._id, () => api.patch(`/users/admins/${a._id}/status`, { isActive: !a.isActive }), "Failed to update status")}>
                                                                {busy === a._id ? "Saving…" : a.isActive ? "Deactivate" : "Activate"}
                                                            </button>
                                                            <button disabled={!!busy} onClick={() => setConfirmId(a._id)} className={`${btn} text-red-600 hover:bg-red-50`}>Delete</button>
                                                        </>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        <p className="border-t border-slate-100 px-5 py-3 text-sm text-slate-500">
                            {loading ? "Loading admins…" : admins.length === 0 ? "No admins to show. Use Add admin to create one." : `Showing ${visible.length} of ${admins.length} admins`}
                        </p>
                    </section>
                </div>
            </main>

            <dialog ref={drawer} aria-labelledby="add-title" className="fixed inset-y-0 left-auto right-0 m-0 h-full max-h-none w-full max-w-md bg-white p-0 shadow-xl backdrop:bg-slate-900/40">
                <form onSubmit={handleCreate} className="flex h-full flex-col">
                    <h2 id="add-title" className="border-b border-slate-200 p-6 text-lg font-semibold">Add admin</h2>
                    <div className="flex-1 space-y-4 overflow-y-auto p-6">
                        {alert}
                        {FIELDS.map((f) => (
                            <label key={f.key} className="block text-sm font-medium text-slate-700">
                                {f.label}
                                <input required type={f.type} value={form[f.key]}
                                    minLength={f.key === "password" ? 6 : undefined}
                                    autoComplete={f.key === "password" ? "new-password" : "off"}
                                    onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                                    className={`mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-normal ${focus}`} />
                            </label>
                        ))}
                        <p className="text-xs text-slate-500">Password needs at least 6 characters.</p>
                    </div>
                    <div className="flex justify-end gap-2 border-t border-slate-200 p-4">
                        <button type="button" onClick={() => drawer.current?.close()} className={outline}>Cancel</button>
                        <button type="submit" disabled={!!busy} className={primary}>{busy === "create" ? "Adding…" : "Add admin"}</button>
                    </div>
                </form>
            </dialog>
        </div>
    );
}