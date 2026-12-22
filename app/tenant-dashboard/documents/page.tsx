"use client";

// =============================================================================
// Tenant Documents - RentalHub (redesign, single file)
//
// Logic unchanged: search, category filter, upload (file -> base64 or URL),
// POST /documents, download / open. Only the UI is new, and it now matches the
// redesigned tenant dashboard (light sidebar, teal accent, dark summary card).
// Upload modal: bottom sheet on mobile, centred dialog on desktop, no blur.
// =============================================================================

import {
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type ComponentType,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  Download,
  FileImage,
  FileText,
  FolderOpen,
  Home,
  LayoutDashboard,
  Link2,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  UploadCloud,
  UserRound,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api-client";
import { useTenantPortalStore } from "@/lib/stores/useTenantPortalStore";

// =============================================================================
// 1. TYPES + CONSTANTS
// =============================================================================

const CATEGORIES = [
  "Lease Agreement",
  "ID Proof",
  "Police Verification",
  "Property Deed",
  "Tax Receipt",
  "Insurance",
  "Other",
] as const;

type DocumentCategory = (typeof CATEGORIES)[number];
type DocumentStatus = "Active" | "Expiring Soon" | "Expired";
type IconType = ComponentType<{ className?: string }>;

type DocumentRecord = {
  _id?: string;
  id?: string;
  title: string;
  category: DocumentCategory;
  propertyName: string;
  tenantName: string;
  fileName: string;
  fileType: string;
  fileUrl: string;
  expiryDate: string;
  status: DocumentStatus;
  notes: string;
  createdAt?: string;
};

type CategoryFilter = "All" | DocumentCategory;

// =============================================================================
// 2. HELPERS + STYLE TOKENS
// =============================================================================

const CARD = "rounded-2xl border border-slate-200 bg-white shadow-xs";
const FOCUS =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600";

const inputClass =
  "h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10";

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

function getDocumentId(document: DocumentRecord) {
  return document.id ?? document._id;
}

const CATEGORY_STYLE: Record<DocumentCategory, string> = {
  "Lease Agreement": "bg-teal-50 text-teal-700 ring-teal-600/15",
  "ID Proof": "bg-sky-50 text-sky-700 ring-sky-600/15",
  "Police Verification": "bg-violet-50 text-violet-700 ring-violet-600/15",
  "Property Deed": "bg-amber-50 text-amber-700 ring-amber-600/15",
  "Tax Receipt": "bg-rose-50 text-rose-700 ring-rose-600/15",
  Insurance: "bg-emerald-50 text-emerald-700 ring-emerald-600/15",
  Other: "bg-slate-100 text-slate-700 ring-slate-500/15",
};

function categoryStyle(category: DocumentCategory) {
  return CATEGORY_STYLE[category] ?? CATEGORY_STYLE.Other;
}

const STATUS_STYLE: Record<DocumentStatus, { chip: string; dot: string }> = {
  Active: {
    chip: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    dot: "bg-emerald-500",
  },
  "Expiring Soon": {
    chip: "bg-amber-50 text-amber-700 ring-amber-600/20",
    dot: "bg-amber-500",
  },
  Expired: {
    chip: "bg-rose-50 text-rose-700 ring-rose-600/20",
    dot: "bg-rose-500",
  },
};

function statusOf(document: DocumentRecord): DocumentStatus {
  return STATUS_STYLE[document.status] ? document.status : "Active";
}

// Icon and colour by file type
function fileVisual(fileType?: string): {
  icon: IconType;
  tone: string;
  label: string;
} {
  const type = String(fileType || "").toUpperCase();
  if (type === "PDF")
    return { icon: FileText, tone: "bg-rose-50 text-rose-600", label: "PDF" };
  if (["JPG", "JPEG", "PNG", "WEBP"].includes(type))
    return { icon: FileImage, tone: "bg-sky-50 text-sky-600", label: type };
  if (["DOC", "DOCX"].includes(type))
    return { icon: FileText, tone: "bg-blue-50 text-blue-600", label: type };
  if (type === "LINK")
    return { icon: Link2, tone: "bg-slate-100 text-slate-600", label: "LINK" };
  return {
    icon: FileText,
    tone: "bg-slate-100 text-slate-600",
    label: type || "FILE",
  };
}

// =============================================================================
// 3. ANIMATION CSS (explicit from/to, off for reduced motion)
// =============================================================================

const STYLES = `
@keyframes tp-rise {
  from { opacity: 0; transform: translateY(10px); }
  to   { opacity: 1; transform: translateY(0); }
}
@keyframes tp-fade {
  from { opacity: 0; }
  to   { opacity: 1; }
}
@keyframes tp-sheet {
  from { opacity: 0; transform: translateY(24px); }
  to   { opacity: 1; transform: translateY(0); }
}
.tp-rise  { animation: tp-rise 450ms cubic-bezier(0.2, 0.8, 0.2, 1) both; }
.tp-fade  { animation: tp-fade 200ms ease-out both; }
.tp-sheet { animation: tp-sheet 300ms cubic-bezier(0.2, 0.8, 0.2, 1) both; }
@media (prefers-reduced-motion: reduce) {
  .tp-rise, .tp-fade, .tp-sheet { animation: none; }
}
`;

const delay = (ms: number): CSSProperties => ({ animationDelay: `${ms}ms` });

// =============================================================================
// 4. NAVIGATION + SHELL (same as the dashboard)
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

function PortalShell(props: {
  name?: string;
  subtitle?: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const initial = (props.name?.charAt(0) || "T").toUpperCase();

  return (
    <div className="min-h-screen bg-slate-100/70 text-slate-900 antialiased">
      <style>{STYLES}</style>

      {/* Sidebar (desktop) */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-16 items-center gap-2.5 px-5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-white">
            <Home className="h-5 w-5" />
          </span>
          <div className="leading-tight">
            <p className="text-sm font-semibold">RentalHub</p>
            <p className="text-xs text-slate-500">Tenant portal</p>
          </div>
        </div>

        <nav
          className="flex-1 space-y-1 px-3 py-2"
          aria-label="Tenant navigation"
        >
          {NAV_ITEMS.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${FOCUS} ${
                  active
                    ? "bg-teal-50 text-teal-800"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <item.icon
                  className={`h-4 w-4 ${active ? "text-teal-600" : "text-slate-400"}`}
                />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <Link
          href="/tenant-dashboard/profile"
          className={`m-3 flex items-center gap-3 rounded-xl border border-slate-200 p-3 hover:bg-slate-50 ${FOCUS}`}
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-900 text-sm font-semibold text-white">
            {initial}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">
              {props.name ?? "Tenant"}
            </p>
            <p className="truncate text-xs text-slate-500">
              {props.subtitle ?? "Your profile"}
            </p>
          </div>
        </Link>
      </aside>

      <div className="pb-24 lg:pb-10 lg:pl-60">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-slate-200 bg-white/85 px-4 backdrop-blur sm:px-6 lg:px-8">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-600 text-white lg:hidden">
            <Home className="h-4 w-4" />
          </span>
          <p className="text-sm font-medium text-slate-900">Documents</p>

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

        {props.children}
      </div>

      {/* Tab bar (mobile) */}
      <nav
        className="fixed inset-x-0 bottom-0 z-50 border-t border-slate-200 bg-white/95 backdrop-blur lg:hidden"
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
// 5. SMALL UI PARTS
// =============================================================================

function StatusChip({ status }: { status: DocumentStatus }) {
  const style = STATUS_STYLE[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${style.chip}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      {status}
    </span>
  );
}

function CategoryChip({ category }: { category: DocumentCategory }) {
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${categoryStyle(category)}`}
    >
      {category}
    </span>
  );
}

function FileBadge({
  fileType,
  size = "md",
}: {
  fileType?: string;
  size?: "md" | "lg";
}) {
  const visual = fileVisual(fileType);
  return (
    <span
      className={`flex shrink-0 flex-col items-center justify-center rounded-xl ${visual.tone} ${
        size === "lg" ? "h-11 w-11" : "h-10 w-10"
      }`}
    >
      <visual.icon className="h-5 w-5" />
      <span className="text-[8px] font-bold leading-none">{visual.label}</span>
    </span>
  );
}

function Field(props: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs font-semibold text-slate-700">
        {props.label}
      </span>
      <div className="mt-1.5">{props.children}</div>
      {props.hint && (
        <span className="mt-1 block text-[11px] text-slate-500">
          {props.hint}
        </span>
      )}
    </label>
  );
}

// =============================================================================
// 6. PAGE
// =============================================================================

export default function DocumentsPage() {
  const tenant = useTenantPortalStore((state) => state.tenant);
  const property = useTenantPortalStore((state) => state.property);
  const rawDocuments = useTenantPortalStore((state) => state.documents);
  const loading = useTenantPortalStore((state) => state.loading);
  const fetchPortalData = useTenantPortalStore(
    (state) => state.fetchPortalData,
  );

  const documents = rawDocuments as DocumentRecord[];

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("All");
  const [refreshing, setRefreshing] = useState(false);

  const [showUpload, setShowUpload] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submitSuccess, setSubmitSuccess] = useState("");

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<DocumentCategory>("Lease Agreement");
  const [fileName, setFileName] = useState("");
  const [fileType, setFileType] = useState("PDF");
  const [fileUrl, setFileUrl] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    void fetchPortalData();
  }, [fetchPortalData]);

  // ----- Counts (summary card + chips) -----
  const statusCounts = useMemo(() => {
    const counts: Record<DocumentStatus, number> = {
      Active: 0,
      "Expiring Soon": 0,
      Expired: 0,
    };
    for (const document of documents) counts[statusOf(document)] += 1;
    return counts;
  }, [documents]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<CategoryFilter, number>([["All", documents.length]]);
    for (const document of documents) {
      counts.set(document.category, (counts.get(document.category) ?? 0) + 1);
    }
    return counts;
  }, [documents]);

  // ----- Search + filter (logic unchanged) -----
  const filteredDocuments = useMemo(() => {
    const query = search.trim().toLowerCase();
    return documents
      .filter((document) => {
        const matchesCategory =
          categoryFilter === "All" || document.category === categoryFilter;
        const searchableText =
          `${document.title} ${document.fileName} ${document.category} ${document.notes}`.toLowerCase();
        return matchesCategory && searchableText.includes(query);
      })
      .sort(
        (a, b) =>
          new Date(b.createdAt ?? 0).getTime() -
          new Date(a.createdAt ?? 0).getTime(),
      );
  }, [documents, search, categoryFilter]);

  // Esc closes the modal
  useEffect(() => {
    if (!showUpload) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !submitting) {
        setShowUpload(false);
        resetForm();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showUpload, submitting]);

  function resetForm() {
    setTitle("");
    setCategory("Lease Agreement");
    setFileName("");
    setFileType("PDF");
    setFileUrl("");
    setExpiryDate("");
    setNotes("");
    setSubmitError("");
  }

  function openUpload() {
    setSubmitSuccess("");
    setShowUpload(true);
  }

  function closeUpload() {
    if (submitting) return;
    setShowUpload(false);
    resetForm();
  }

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await fetchPortalData(true);
    } finally {
      setRefreshing(false);
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      setSubmitError(
        "File size must be under 2 MB. Use a cloud URL for larger files.",
      );
      return;
    }

    const extension = file.name.split(".").pop()?.toUpperCase() || "FILE";
    const reader = new FileReader();

    reader.onload = () => {
      setSubmitError("");
      setFileName(file.name);
      setFileType(extension);
      setFileUrl(String(reader.result || ""));
      setTitle((current) => current || file.name.replace(/\.[^/.]+$/, ""));
    };

    reader.readAsDataURL(file);
  }

  function clearSelectedFile() {
    setFileName("");
    setFileType("PDF");
    setFileUrl("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError("");
    setSubmitSuccess("");

    if (!title.trim()) {
      setSubmitError("Document title is required.");
      return;
    }

    if (!fileUrl.trim()) {
      setSubmitError("Upload a file or provide a document URL.");
      return;
    }

    const payload = {
      title: title.trim(),
      category,
      propertyName: property?.name ?? tenant?.propertyName ?? "General",
      tenantName: tenant?.name ?? "",
      fileName: fileName.trim() || title.trim(),
      fileType,
      fileUrl: fileUrl.trim(),
      expiryDate,
      status: "Active",
      notes: notes.trim(),
    };

    try {
      setSubmitting(true);
      await api.post("/documents", payload);
      await fetchPortalData(true);

      setSubmitSuccess("Document uploaded successfully.");
      setShowUpload(false);
      resetForm();
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : "Document could not be uploaded.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  function openDocument(document: DocumentRecord) {
    if (!document.fileUrl) return;

    if (document.fileUrl.startsWith("data:")) {
      const link = window.document.createElement("a");
      link.href = document.fileUrl;
      link.download = document.fileName || `${document.title}.pdf`;
      link.click();
      return;
    }

    window.open(document.fileUrl, "_blank", "noopener,noreferrer");
  }

  const hasLocalFile = fileUrl.startsWith("data:");
  const needsRenewal = statusCounts.Expired + statusCounts["Expiring Soon"];
  const shellProps = {
    name: tenant?.name,
    subtitle: tenant?.unit ?? tenant?.propertyName,
  };

  // ----------------------------- LOADING -----------------------------
  if (loading && documents.length === 0) {
    return (
      <PortalShell {...shellProps}>
        <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
          <Skeleton className="h-10 w-52 rounded-xl" />
          <Skeleton className="h-44 w-full rounded-2xl" />
          <Skeleton className="h-24 w-full rounded-2xl" />
          <Skeleton className="h-80 w-full rounded-2xl" />
        </div>
      </PortalShell>
    );
  }

  return (
    <PortalShell {...shellProps}>
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {/* ============================ HEADER ============================ */}
        <div className="tp-rise flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-slate-500">Tenant portal</p>
            <h1 className="mt-0.5 text-2xl font-semibold tracking-tight sm:text-3xl">
              Documents
            </h1>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              aria-label="Refresh documents"
              onClick={() => void handleRefresh()}
              disabled={refreshing}
              className={`inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS}`}
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={openUpload}
              className={`inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl bg-teal-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-teal-700 ${FOCUS}`}
            >
              <UploadCloud className="h-4 w-4" />
              Upload
            </button>
          </div>
        </div>

        {/* ============================ ALERTS ============================ */}
        {submitError && !showUpload && (
          <div
            role="alert"
            className="tp-rise flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span className="flex-1">{submitError}</span>
            <button
              type="button"
              aria-label="Dismiss"
              onClick={() => setSubmitError("")}
              className="cursor-pointer rounded-md p-1 text-rose-500 hover:bg-rose-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {submitSuccess && (
          <div
            role="status"
            className="tp-rise flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span className="flex-1">{submitSuccess}</span>
            <button
              type="button"
              aria-label="Dismiss"
              onClick={() => setSubmitSuccess("")}
              className="cursor-pointer rounded-md p-1 text-emerald-600 hover:bg-emerald-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {needsRenewal > 0 && (
          <div
            role="status"
            className="tp-rise flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span className="flex-1">
              {statusCounts.Expired > 0 && `${statusCounts.Expired} expired`}
              {statusCounts.Expired > 0 &&
                statusCounts["Expiring Soon"] > 0 &&
                " and "}
              {statusCounts["Expiring Soon"] > 0 &&
                `${statusCounts["Expiring Soon"]} expiring soon`}
              . Upload renewed copies to keep your records valid.
            </span>
            <button
              type="button"
              onClick={openUpload}
              className={`cursor-pointer font-medium underline underline-offset-2 ${FOCUS}`}
            >
              Upload now
            </button>
          </div>
        )}

        {/* ============================ SUMMARY ============================ */}
        <section
          className="tp-rise relative isolate overflow-hidden rounded-2xl bg-white p-6 text-black ring-1 ring-slate-200 sm:p-7"
          style={delay(60)}
        >
          <div className="pointer-events-none absolute -right-20 -top-24 -z-10 h-64 w-64 rounded-full bg-teal-400/10 blur-2xl" />

          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-4">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-slate-900 ring-1 ring-slate-200">
                <FolderOpen className="h-6 w-6" />
              </span>

              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-700">
                  Your documents
                </p>

                <p className="mt-1 text-3xl font-semibold tabular-nums tracking-tight text-slate-950 sm:text-4xl">
                  {documents.length}{" "}
                  <span className="text-xl font-medium text-slate-500 sm:text-2xl">
                    {documents.length === 1 ? "document" : "documents"}
                  </span>
                </p>

                <p className="mt-1 text-sm text-slate-500">
                  Lease, identity and property documents
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 sm:gap-3 lg:w-[26rem]">
              {(
                [
                  {
                    key: "Active",
                    icon: ShieldCheck,
                    tone: "text-emerald-600",
                  },
                  {
                    key: "Expiring Soon",
                    icon: CalendarClock,
                    tone: "text-amber-600",
                  },
                  {
                    key: "Expired",
                    icon: AlertTriangle,
                    tone: "text-rose-600",
                  },
                ] as const
              ).map((item) => (
                <div
                  key={item.key}
                  className="rounded-xl bg-slate-50 p-3 ring-1 ring-inset ring-slate-200 transition-colors hover:bg-slate-100"
                >
                  <item.icon className={`h-4 w-4 ${item.tone}`} />

                  <p className="mt-2 text-xl font-semibold tabular-nums leading-none text-slate-950">
                    {statusCounts[item.key]}
                  </p>

                  <p
                    className={`mt-1 truncate text-[11px] font-medium ${item.tone}`}
                  >
                    {item.key}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ===================== SEARCH + CATEGORY ===================== */}
        <section className={`${CARD} tp-rise space-y-3 p-4`} style={delay(120)}>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by title, file name or notes…"
              aria-label="Search documents"
              className={`${inputClass} pl-10 pr-10`}
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearch("")}
                className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Category chips: scroll sideways on mobile */}
          <div
            className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]"
            role="tablist"
            aria-label="Filter by category"
          >
            {(["All", ...CATEGORIES] as CategoryFilter[]).map((item) => {
              const active = categoryFilter === item;
              const count = categoryCounts.get(item) ?? 0;
              return (
                <button
                  key={item}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategoryFilter(item)}
                  className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${FOCUS} ${
                    active
                      ? "bg-teal-600 text-white"
                      : "border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900"
                  }`}
                >
                  {item === "All" ? "All categories" : item}
                  <span
                    className={`rounded-full px-1.5 text-[10px] tabular-nums ${
                      active
                        ? "bg-white/20 text-white"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* ============================ LIST ============================ */}
        <section className={`${CARD} tp-rise`} style={delay(180)}>
          <div className="flex items-center justify-between gap-3 px-5 pt-5">
            <div>
              <h2 className="text-base font-semibold tracking-tight">
                Document list
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {filteredDocuments.length}{" "}
                {filteredDocuments.length === 1 ? "document" : "documents"}{" "}
                found
              </p>
            </div>
          </div>

          {filteredDocuments.length > 0 ? (
            <>
              {/* ----- Mobile: cards ----- */}
              <ul className="mt-4 divide-y divide-slate-100 border-t border-slate-100 md:hidden">
                {filteredDocuments.map((document) => {
                  const id = getDocumentId(document);
                  return (
                    <li
                      key={id ?? `${document.title}-${document.fileUrl}`}
                      className="flex gap-3 px-5 py-4"
                    >
                      <FileBadge fileType={document.fileType} size="lg" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="truncate text-sm font-semibold">
                            {document.title}
                          </p>
                          <StatusChip status={statusOf(document)} />
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                          <CategoryChip category={document.category} />
                          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                            <CalendarDays className="h-3 w-3" />
                            {document.expiryDate
                              ? `Expires ${formatDate(document.expiryDate)}`
                              : `Added ${formatDate(document.createdAt)}`}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label={`Download ${document.title}`}
                        onClick={() => openDocument(document)}
                        className={`flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center self-center rounded-xl border border-slate-300 text-slate-700 transition-colors hover:bg-slate-50 ${FOCUS}`}
                      >
                        <Download className="h-4 w-4" />
                      </button>
                    </li>
                  );
                })}
              </ul>

              {/* ----- Desktop: table ----- */}
              <div className="mt-4 hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead className="border-y border-slate-100 bg-slate-50 text-xs text-slate-500">
                    <tr>
                      <th className="py-2.5 pl-5 pr-3 font-medium">Document</th>
                      <th className="px-3 py-2.5 font-medium">Category</th>
                      <th className="px-3 py-2.5 font-medium">Status</th>
                      <th className="px-3 py-2.5 font-medium">
                        Expiry / Added
                      </th>
                      <th className="py-2.5 pl-3 pr-5 text-right font-medium">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredDocuments.map((document) => {
                      const id = getDocumentId(document);
                      return (
                        <tr
                          key={id ?? `${document.title}-${document.fileUrl}`}
                          className="transition-colors hover:bg-slate-50"
                        >
                          <td className="py-3.5 pl-5 pr-3">
                            <div className="flex items-center gap-3">
                              <FileBadge fileType={document.fileType} />
                              <div className="min-w-0">
                                <p className="truncate font-medium">
                                  {document.title}
                                </p>
                                <p className="max-w-[260px] truncate text-xs text-slate-500">
                                  {document.fileName || "Document"}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3.5">
                            <CategoryChip category={document.category} />
                          </td>
                          <td className="px-3 py-3.5">
                            <StatusChip status={statusOf(document)} />
                          </td>
                          <td className="whitespace-nowrap px-3 py-3.5 text-slate-700">
                            {document.expiryDate ? (
                              <>
                                <span className="text-xs text-slate-500">
                                  Expires{" "}
                                </span>
                                {formatDate(document.expiryDate)}
                              </>
                            ) : (
                              <>
                                <span className="text-xs text-slate-500">
                                  Added{" "}
                                </span>
                                {formatDate(document.createdAt)}
                              </>
                            )}
                          </td>
                          <td className="py-3.5 pl-3 pr-5 text-right">
                            <button
                              type="button"
                              aria-label={`Download ${document.title}`}
                              onClick={() => openDocument(document)}
                              className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 ${FOCUS}`}
                            >
                              <Download className="h-3.5 w-3.5" />
                              {document.fileUrl?.startsWith("data:")
                                ? "Download"
                                : "Open"}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="p-5">
              <div className="flex flex-col items-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-5 py-12 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white shadow-xs ring-1 ring-slate-200">
                  <FileText className="h-5 w-5 text-slate-400" />
                </span>
                <h3 className="mt-3 text-sm font-semibold text-slate-800">
                  No documents found
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Upload a document or change the selected filter.
                </p>
                <div className="mt-4 flex gap-2">
                  {(search || categoryFilter !== "All") && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearch("");
                        setCategoryFilter("All");
                      }}
                      className={`cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 ${FOCUS}`}
                    >
                      Clear filters
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={openUpload}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 ${FOCUS}`}
                  >
                    <UploadCloud className="h-3.5 w-3.5" />
                    Upload document
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      </main>

      {/* ============================ UPLOAD MODAL ============================ */}
      {showUpload && (
        <div
          className="tp-fade fixed inset-0 z-[100] flex items-end justify-center bg-slate-950/50 sm:items-center sm:p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeUpload();
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="upload-title"
        >
          <div className="tp-sheet flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-w-lg sm:rounded-3xl">
            {/* Modal header */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                  <UploadCloud className="h-5 w-5" />
                </span>
                <div>
                  <h2
                    id="upload-title"
                    className="text-base font-semibold text-slate-900"
                  >
                    Upload document
                  </h2>
                  <p className="text-xs text-slate-500">
                    Add a file or paste a cloud URL
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close upload form"
                onClick={closeUpload}
                disabled={submitting}
                className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 ${FOCUS}`}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              id="upload-form"
              onSubmit={handleSubmit}
              className="flex-1 space-y-4 overflow-y-auto px-5 py-5 sm:px-6"
            >
              {submitError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  {submitError}
                </div>
              )}

              {/* File drop zone */}
              {hasLocalFile ? (
                <div className="flex items-center gap-3 rounded-2xl border border-teal-200 bg-teal-50/60 p-3.5">
                  <FileBadge fileType={fileType} size="lg" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{fileName}</p>
                    <p className="flex items-center gap-1 text-xs text-teal-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Ready to upload
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Remove selected file"
                    onClick={clearSelectedFile}
                    className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-white hover:text-slate-900 ${FOCUS}`}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <label className="flex cursor-pointer flex-col items-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-7 text-center transition-colors focus-within:border-teal-500 hover:border-teal-400 hover:bg-teal-50/40">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white shadow-xs ring-1 ring-slate-200">
                    <UploadCloud className="h-5 w-5 text-teal-600" />
                  </span>
                  <span className="mt-3 text-sm font-semibold text-slate-900">
                    Tap to choose a file
                  </span>
                  <span className="mt-0.5 text-xs text-slate-500">
                    PDF, JPG, PNG, DOC · up to 2 MB
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>
              )}

              {!hasLocalFile && (
                <>
                  <div className="flex items-center gap-3 text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    <span className="h-px flex-1 bg-slate-200" />
                    or
                    <span className="h-px flex-1 bg-slate-200" />
                  </div>

                  <Field label="Document URL">
                    <div className="relative">
                      <Link2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        value={fileUrl}
                        onChange={(event) => {
                          setFileUrl(event.target.value);
                          setFileName(event.target.value);
                          setFileType("LINK");
                        }}
                        placeholder="https://example.com/document.pdf"
                        className={`${inputClass} pl-10`}
                      />
                    </div>
                  </Field>
                </>
              )}

              <Field label="Document title">
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="Example: Rent Agreement"
                  className={inputClass}
                />
              </Field>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Category">
                  <select
                    value={category}
                    onChange={(event) =>
                      setCategory(event.target.value as DocumentCategory)
                    }
                    className={inputClass}
                  >
                    {CATEGORIES.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="Expiry date" hint="Optional">
                  <input
                    type="date"
                    value={expiryDate}
                    onChange={(event) => setExpiryDate(event.target.value)}
                    className={inputClass}
                  />
                </Field>
              </div>

              <Field label="Notes" hint="Optional">
                <textarea
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  rows={3}
                  placeholder="Anything your landlord should know…"
                  className={`${inputClass} h-auto py-3`}
                />
              </Field>
            </form>

            {/* Modal footer */}
            <div
              className="flex gap-3 border-t border-slate-100 bg-slate-50 px-5 py-4 sm:px-6"
              style={{
                paddingBottom: "max(1rem, env(safe-area-inset-bottom))",
              }}
            >
              <Button
                type="button"
                variant="outline"
                className="h-11 flex-1 rounded-xl bg-white font-semibold"
                disabled={submitting}
                onClick={closeUpload}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                form="upload-form"
                className="h-11 flex-1 rounded-xl bg-teal-600 font-semibold text-white hover:bg-teal-700"
                disabled={submitting}
              >
                {submitting ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <UploadCloud />
                )}
                {submitting ? "Uploading..." : "Upload document"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </PortalShell>
  );
}
