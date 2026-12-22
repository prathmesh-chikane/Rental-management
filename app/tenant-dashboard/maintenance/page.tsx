"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { Bell, Home } from "lucide-react";
import { api } from "@/lib/api-client";
import { useTenantPortalStore } from "@/lib/stores/useTenantPortalStore";

type Ticket = {
  _id: string;
  ticketNo: string;
  title: string;
  category: string;
  priority: string;
  status: string;
  assignedTo?: string;
  assignedPhone?: string;
  createdAt?: string;
};

const CATEGORIES = ["Plumbing", "Electrical", "Appliance", "Cleaning", "Other"];
const PRIORITIES = ["Low", "Medium", "High", "Urgent"];

const ASSIGNEE_LABEL: Record<string, string> = {
  Plumbing: "Plumber",
  Electrical: "Electrician",
  Appliance: "Appliance technician",
  Cleaning: "Cleaner",
  Other: "Assigned staff",
};

const PRIORITY_STYLE: Record<string, string> = {
  Low: "text-slate-500",
  Medium: "text-sky-700",
  High: "text-amber-700",
  Urgent: "text-red-700 font-semibold",
};

const STEPS = ["Received", "In progress", "Resolved"];
const STEP_STYLE = [
  "bg-blue-50 text-blue-800",
  "bg-amber-50 text-amber-800",
  "bg-emerald-50 text-emerald-800",
];
const FILTERS = [
  { label: "All", step: null },
  { label: "Received", step: 0 },
  { label: "In progress", step: 1 },
  { label: "Resolved", step: 2 },
  { label: "Cancelled", step: -1 },
];

// Maps the backend status to a progress step. -1 means cancelled.
function getStep(status: string) {
  const s = status.toLowerCase();
  if (/cancel|reject/.test(s)) return -1;
  if (/resolv|complet|closed|done/.test(s)) return 2;
  if (/progress|assign/.test(s)) return 1;
  return 0;
}

function formatDate(value?: string) {
  const date = new Date(value ?? "");
  return Number.isNaN(date.getTime())
    ? "-"
    : date.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
}

const field =
  "mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-normal outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100";
const primary =
  "rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:opacity-50";

function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-block whitespace-nowrap rounded px-2 py-0.5 text-xs font-semibold ${STEP_STYLE[getStep(status)] ?? "bg-slate-100 text-slate-700"}`}
    >
      {status}
    </span>
  );
}

// Right-side panel. The native dialog handles focus and the Escape key.
function Drawer({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-label={title}
      className="m-0 ml-auto h-dvh max-h-dvh w-full max-w-md overflow-y-auto bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-900/40"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
        <h2 className="font-semibold">{title}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="rounded px-2 text-xl text-slate-500 hover:bg-slate-100"
        >
          ×
        </button>
      </div>
      <div className="p-5">{children}</div>
    </dialog>
  );
}

const FOCUS =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600";

// Same top bar as the Documents page.
function TopBar() {
  const tenant = useTenantPortalStore((state) => state.tenant);
  const fetchPortalData = useTenantPortalStore(
    (state) => state.fetchPortalData,
  );
  const initial = (tenant?.name?.charAt(0) || "T").toUpperCase();

  useEffect(() => {
    void fetchPortalData();
  }, [fetchPortalData]);

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-slate-200 bg-white/85 px-4 backdrop-blur sm:px-6 lg:px-8">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-600 text-white lg:hidden">
        <Home className="h-4 w-4" />
      </span>
      <p className="text-sm font-medium text-slate-900">Maintenance</p>

      <div className="ml-auto flex items-center gap-2">
        <Link
          href="/tenant-dashboard/notification"
          aria-label="Notifications"
          className={`flex h-9 w-9 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 ${FOCUS}`}
        >
          <Bell className="h-4 w-4" />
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
  );
}

export default function MaintenancePage() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Plumbing");
  const [priority, setPriority] = useState("Medium");
  const [filter, setFilter] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [success, setSuccess] = useState("");

  const loadTickets = useCallback(async () => {
    try {
      const data = await api.get<Ticket[]>("/maintenance/mine");
      setTickets(Array.isArray(data) ? data : []);
      setLoadError("");
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Tickets could not load.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    api
      .get<Ticket[]>("/maintenance/mine")
      .then((data) => {
        if (active) {
          setTickets(Array.isArray(data) ? data : []);
          setLoadError("");
        }
      })
      .catch((err: unknown) => {
        if (active)
          setLoadError(
            err instanceof Error ? err.message : "Tickets could not load.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  // If admin assigns a plumber while this page is open, refresh the ticket list.
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadTickets();
    }, 15000);

    return () => window.clearInterval(timer);
  }, [loadTickets]);

  async function submitTicket(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setSubmitError("");
    setSuccess("");

    try {
      await api.post("/maintenance/mine", {
        title,
        category,
        priority,
        // The backend sets the authenticated tenant's property/unit itself.
        propertyName: "Tenant property",
        unit: "Tenant unit",
      });

      setTitle("");
      setFilter(null);
      setQuery("");
      setCreating(false);
      setSuccess("Request sent.");
      await loadTickets();
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Request could not be submitted.",
      );
    } finally {
      setSaving(false);
    }
  }

  const count = (step: number | null) =>
    step === null
      ? tickets.length
      : tickets.filter((t) => getStep(t.status) === step).length;

  const search = query.trim().toLowerCase();
  const visible = tickets.filter(
    (t) =>
      (filter === null || getStep(t.status) === filter) &&
      `${t.ticketNo} ${t.title} ${t.category}`.toLowerCase().includes(search),
  );
  const selected = tickets.find((t) => t._id === selectedId);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 lg:pl-64">
      <TopBar />
      <main className="p-4 sm:p-6">
        <div className="mx-auto max-w-6xl">
          <header className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-semibold">Maintenance</h1>
              <p className="text-sm text-slate-500">
                Report an issue and track its status.
              </p>
            </div>
            <button
              type="button"
              className={primary}
              onClick={() => {
                setCreating(true);
                setSubmitError("");
                setSuccess("");
              }}
            >
              New request
            </button>
          </header>

          {success && (
            <p
              role="status"
              className="mt-4 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
            >
              {success}
            </p>
          )}
          {loadError && (
            <div
              role="alert"
              className="mt-4 flex justify-between gap-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
            >
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => void loadTickets()}
                className="font-semibold underline"
              >
                Try again
              </button>
            </div>
          )}

          <section
            aria-label="Your requests"
            className="mt-4 overflow-hidden rounded-lg border border-slate-200 bg-white"
          >
            <div className="flex flex-wrap items-center justify-between gap-x-4 border-b border-slate-200 px-3">
              <div className="flex overflow-x-auto">
                {FILTERS.map((f) => (
                  <button
                    key={f.label}
                    type="button"
                    aria-pressed={filter === f.step}
                    onClick={() => setFilter(f.step)}
                    className={`whitespace-nowrap border-b-2 px-3 py-3 text-sm ${filter === f.step ? "border-blue-700 font-semibold text-blue-800" : "border-transparent text-slate-600 hover:text-slate-900"}`}
                  >
                    {f.label}{" "}
                    <span className="text-slate-400">{count(f.step)}</span>
                  </button>
                ))}
              </div>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search tickets"
                aria-label="Search tickets"
                className={`${field} mb-2 sm:my-2 sm:w-64`}
              />
            </div>

            {loading ? (
              <p className="p-8 text-center text-sm text-slate-500">
                Loading...
              </p>
            ) : visible.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                {tickets.length
                  ? "No requests match this view."
                  : loadError
                    ? "Requests are unavailable."
                    : "No maintenance requests yet."}
              </p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="hidden bg-slate-50 text-slate-500 md:table-header-group">
                  <tr>
                    {[
                      "Ticket",
                      "Issue",
                      "Category",
                      "Priority",
                      "Assigned to",
                      "Created",
                      "Status",
                    ].map((h) => (
                      <th key={h} className="px-4 py-2 font-medium">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visible.map((t) => (
                    <tr
                      key={t._id}
                      onClick={() => setSelectedId(t._id)}
                      className="flex cursor-pointer flex-wrap items-center justify-between hover:bg-slate-50 md:table-row"
                    >
                      <td className="hidden whitespace-nowrap px-4 py-3 text-slate-500 md:table-cell">
                        {t.ticketNo}
                      </td>
                      <td className="min-w-0 flex-1 px-4 py-3">
                        <button
                          type="button"
                          className="break-words text-left font-medium hover:underline"
                        >
                          {t.title}
                        </button>
                        <span className="block text-xs text-slate-500 md:hidden">
                          {t.ticketNo}, {t.category}
                        </span>
                      </td>
                      <td className="hidden px-4 py-3 md:table-cell">
                        {t.category}
                      </td>
                      <td
                        className={`hidden px-4 py-3 md:table-cell ${PRIORITY_STYLE[t.priority] ?? ""}`}
                      >
                        {t.priority}
                      </td>
                      <td className="hidden px-4 py-3 md:table-cell">
                        {t.assignedTo || (
                          <span className="text-slate-400">Not assigned</span>
                        )}
                      </td>
                      <td className="hidden whitespace-nowrap px-4 py-3 text-slate-500 md:table-cell">
                        {formatDate(t.createdAt)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={t.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>

        {creating && (
          <Drawer title="New request" onClose={() => setCreating(false)}>
            <form onSubmit={submitTicket} className="space-y-4">
              <label className="block text-sm font-medium">
                Issue
                <input
                  required
                  minLength={3}
                  autoFocus
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Kitchen tap leaking"
                  className={field}
                />
              </label>
              <label className="block text-sm font-medium">
                Category
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className={field}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label className="block text-sm font-medium">
                Priority
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                  className={field}
                >
                  {PRIORITIES.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              </label>
              {submitError && (
                <p role="alert" className="text-sm text-red-700">
                  {submitError}
                </p>
              )}
              <button
                type="submit"
                disabled={saving}
                className={`${primary} w-full`}
              >
                {saving ? "Sending..." : "Send request"}
              </button>
            </form>
          </Drawer>
        )}

        {selected && (
          <Drawer title={selected.ticketNo} onClose={() => setSelectedId(null)}>
            <h3 className="break-words text-lg font-semibold">
              {selected.title}
            </h3>
            <div className="mt-2">
              <StatusBadge status={selected.status} />
            </div>

            {getStep(selected.status) >= 0 && (
              <ol className="mt-5 grid grid-cols-3 gap-1 text-xs">
                {STEPS.map((label, i) => (
                  <li
                    key={label}
                    className={`border-t-4 pt-2 ${i <= getStep(selected.status) ? "border-blue-700 font-semibold" : "border-slate-200 text-slate-400"}`}
                  >
                    {label}
                  </li>
                ))}
              </ol>
            )}

            <dl className="mt-5 divide-y divide-slate-100 text-sm">
              {[
                ["Category", selected.category],
                ["Priority", selected.priority],
                ["Created", formatDate(selected.createdAt)],
                [
                  ASSIGNEE_LABEL[selected.category] ?? "Assigned staff",
                  selected.assignedTo || "Not assigned yet",
                ],
              ].map(([term, value]) => (
                <div key={term} className="flex justify-between gap-4 py-3">
                  <dt className="text-slate-500">{term}</dt>
                  <dd className="text-right font-medium">{value}</dd>
                </div>
              ))}
            </dl>

            {selected.assignedPhone && (
              <a
                href={`tel:${selected.assignedPhone}`}
                className={`${primary} mt-4 block text-center`}
              >
                Call {selected.assignedPhone}
              </a>
            )}
          </Drawer>
        )}
      </main>
    </div>
  );
}
