"use client";
// हे Next.js App Router पेज आहे: संबंधित URL वर UI दाखवते आणि API मधून डेटा आणते.

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  AlertCircle,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileCheck,
  FileText,
  FolderOpen,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
  User,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { api } from "@/lib/api-client";

// =============================================================================
// 1. TYPES & CONSTANTS
// =============================================================================

const DOCUMENT_CATEGORIES = [
  "Lease Agreement",
  "ID Proof",
  "Police Verification",
  "Property Deed",
  "Tax Receipt",
  "Insurance",
  "Other",
] as const;

type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];
type DocumentStatus = "Active" | "Expiring Soon" | "Expired";

const STATUS_TABS = ["All", "Active", "Expiring Soon", "Expired"] as const;
type StatusTab = (typeof STATUS_TABS)[number];

const STATUS_STYLE: Record<DocumentStatus, string> = {
  Active: "border-emerald-200 bg-emerald-50 text-emerald-700",
  "Expiring Soon": "border-amber-200 bg-amber-50 text-amber-700",
  Expired: "border-rose-200 bg-rose-50 text-rose-700",
};

type DocumentRecord = {
  _id: string;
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

type PropertyOption = { _id?: string; name: string };
type TenantOption = { _id?: string; name: string };
type ListResponse<T> = T[] | { data?: T[] };

function toList<T>(res: ListResponse<T>): T[] {
  return Array.isArray(res) ? res : (res?.data ?? []);
}

const INITIAL_FORM = {
  title: "",
  category: "Lease Agreement" as DocumentCategory,
  propertyName: "General",
  tenantName: "",
  fileName: "",
  fileType: "PDF",
  fileUrl: "",
  expiryDate: "",
  notes: "",
};

// =============================================================================
// 2. SMALL UI COMPONENTS
// =============================================================================

function KpiCard({
  label,
  value,
  hint,
  icon,
  iconClass,
}: {
  label: string;
  value: ReactNode;
  hint: string;
  icon: ReactNode;
  iconClass: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
          {label}
        </span>
        <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${iconClass}`}>
          {icon}
        </span>
      </div>
      <p className="mt-3 text-2xl font-extrabold text-slate-900">{value}</p>
      <p className="mt-1 text-xs font-semibold text-slate-500">{hint}</p>
    </div>
  );
}

// =============================================================================
// 3. MAIN PAGE
// =============================================================================

export default function DocumentsPage() {
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [properties, setProperties] = useState<PropertyOption[]>([]);
  const [tenants, setTenants] = useState<TenantOption[]>([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [pageError, setPageError] = useState("");
  const [formError, setFormError] = useState("");

  // Search, Filters & Pagination
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [statusTab, setStatusTab] = useState<StatusTab>("All");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  // Modals
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<DocumentRecord | null>(null);
  const [viewingDoc, setViewingDoc] = useState<DocumentRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState(INITIAL_FORM);

  // ---------------------------------------------------------------------------
  // Load Documents, Properties & Tenants
  // ---------------------------------------------------------------------------
  const loadData = useCallback(async () => {
    const [docsRes, propsRes, tenantsRes] = await Promise.allSettled([
      api.get<ListResponse<DocumentRecord>>("/documents"),
      api.get<ListResponse<PropertyOption>>("/properties"),
      api.get<ListResponse<TenantOption>>("/tenants"),
    ]);

    setPageError("");

    if (docsRes.status === "fulfilled") {
      setDocuments(toList(docsRes.value));
    } else {
      setPageError("Unable to load documents from server. Please check backend connection.");
    }

    if (propsRes.status === "fulfilled") {
      setProperties(toList(propsRes.value));
    }
    if (tenantsRes.status === "fulfilled") {
      setTenants(toList(tenantsRes.value).filter((t) => Boolean(t?.name)));
    }

    setLoading(false);
    setRefreshing(false);
  }, []);

  const refreshData = useCallback(async () => {
    setRefreshing(true);
    await loadData();
  }, [loadData]);

  useEffect(() => {
    void Promise.resolve().then(loadData);
  }, [loadData]);

  // ---------------------------------------------------------------------------
  // Modal Openers
  // ---------------------------------------------------------------------------
  const openCreateModal = () => {
    setEditingDoc(null);
    setFormError("");
    setFormData(INITIAL_FORM);
    setIsModalOpen(true);
  };

  const openEditModal = (doc: DocumentRecord) => {
    setEditingDoc(doc);
    setFormError("");
    setFormData({
      title: doc.title,
      category: doc.category,
      propertyName: doc.propertyName || "General",
      tenantName: doc.tenantName || "",
      fileName: doc.fileName || "",
      fileType: doc.fileType || "PDF",
      fileUrl: doc.fileUrl || "",
      expiryDate: doc.expiryDate ? doc.expiryDate.slice(0, 10) : "",
      notes: doc.notes || "",
    });
    setIsModalOpen(true);
  };

  // Handle local file upload (converts to Base64 data URL up to 2MB)
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      setFormError("File size must be under 2 MB. For larger files, paste a cloud URL.");
      return;
    }

    const ext = file.name.split(".").pop()?.toUpperCase() || "FILE";
    const reader = new FileReader();
    reader.onload = () => {
      setFormError("");
      setFormData((prev) => ({
        ...prev,
        fileName: file.name,
        fileType: ext,
        fileUrl: String(reader.result || ""),
        title: prev.title || file.name.replace(/\.[^/.]+$/, ""),
      }));
    };
    reader.readAsDataURL(file);
  };

  // ---------------------------------------------------------------------------
  // Save / Update / Delete
  // ---------------------------------------------------------------------------
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");

    if (!formData.title.trim()) {
      setFormError("Document title is required.");
      return;
    }
    if (!formData.fileUrl.trim()) {
      setFormError("Please upload a file or provide a document URL.");
      return;
    }

    const payload = {
      ...formData,
      title: formData.title.trim(),
      fileName: formData.fileName.trim() || formData.title.trim(),
      fileUrl: formData.fileUrl.trim(),
      notes: formData.notes.trim(),
    };

    try {
      setSubmitting(true);
      if (editingDoc) {
        await api.patch(`/documents/${editingDoc._id}`, payload);
      } else {
        await api.post("/documents", payload);
      }
      setIsModalOpen(false);
      setEditingDoc(null);
      await refreshData();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : "Failed to save document");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (doc: DocumentRecord) => {
    if (!confirm(`Are you sure you want to delete "${doc.title}"?`)) return;
    try {
      await api.delete(`/documents/${doc._id}`);
      if (viewingDoc?._id === doc._id) setViewingDoc(null);
      await refreshData();
    } catch (err: unknown) {
      setPageError(err instanceof Error ? err.message : "Failed to delete document");
    }
  };

  const handleOpenFile = (doc: DocumentRecord) => {
    if (!doc.fileUrl) return;
    if (doc.fileUrl.startsWith("data:")) {
      const link = document.createElement("a");
      link.href = doc.fileUrl;
      link.download = doc.fileName || `${doc.title}.pdf`;
      link.click();
    } else {
      window.open(doc.fileUrl, "_blank", "noopener,noreferrer");
    }
  };

  // ---------------------------------------------------------------------------
  // KPI Counts & Filtering
  // ---------------------------------------------------------------------------
  const countByStatus = (tab: StatusTab) =>
    tab === "All" ? documents.length : documents.filter((d) => d.status === tab).length;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((doc) => {
      const matchesStatus = statusTab === "All" || doc.status === statusTab;
      const matchesCategory = categoryFilter === "All" || doc.category === categoryFilter;
      const matchesSearch =
        !q ||
        [doc.title, doc.propertyName, doc.tenantName, doc.fileName, doc.category].some((v) =>
          (v ?? "").toLowerCase().includes(q),
        );
      return matchesStatus && matchesCategory && matchesSearch;
    });
  }, [documents, search, categoryFilter, statusTab]);

  const totalPages = Math.ceil(filtered.length / itemsPerPage);
  const safePage = totalPages > 0 ? Math.min(currentPage, totalPages) : 1;
  const startIndex = (safePage - 1) * itemsPerPage;
  const paginated = filtered.slice(startIndex, startIndex + itemsPerPage);

  if (loading) {
    return (
      <div className="flex min-h-[400px] flex-col items-center justify-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
        <p className="text-sm font-bold text-slate-600">Loading documents from database...</p>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-4 font-sans sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">
            Documents Vault
          </h1>
          <p className="mt-1 text-sm font-medium text-slate-500">
            Store & track lease agreements, KYC IDs, police verification and property deeds
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={refreshData}
            disabled={refreshing}
            className="cursor-pointer gap-2 rounded-xl border-slate-300 bg-white font-bold text-slate-700"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button
            onClick={openCreateModal}
            className="cursor-pointer gap-2 rounded-xl bg-indigo-600 font-bold text-white shadow-md hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Upload Document
          </Button>
        </div>
      </div>

      {/* Error Banner */}
      {pageError && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="flex-1">{pageError}</span>
          <button
            type="button"
            onClick={() => setPageError("")}
            className="cursor-pointer text-rose-600 hover:text-rose-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Total Documents"
          value={documents.length}
          hint="Stored in MongoDB"
          icon={<FolderOpen className="h-5 w-5" />}
          iconClass="bg-indigo-100 text-indigo-600"
        />
        <KpiCard
          label="Active"
          value={countByStatus("Active")}
          hint="Valid & up to date"
          icon={<CheckCircle2 className="h-5 w-5" />}
          iconClass="bg-emerald-100 text-emerald-600"
        />
        <KpiCard
          label="Expiring Soon"
          value={countByStatus("Expiring Soon")}
          hint="Within 30 days"
          icon={<Clock className="h-5 w-5" />}
          iconClass="bg-amber-100 text-amber-600"
        />
        <KpiCard
          label="Expired"
          value={countByStatus("Expired")}
          hint="Needs renewal"
          icon={<ShieldAlert className="h-5 w-5" />}
          iconClass="bg-rose-100 text-rose-600"
        />
      </div>

      {/* Search + Category + Status Tabs */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search by title, property, tenant or filename..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-4 text-sm font-medium text-slate-800 outline-none placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 outline-none focus:border-indigo-500"
          >
            <option value="All">All Categories</option>
            {DOCUMENT_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {STATUS_TABS.map((tab) => {
            const active = statusTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setStatusTab(tab);
                  setCurrentPage(1);
                }}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-all ${active
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
              >
                {tab}
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] ${active ? "bg-white/20" : "bg-white text-slate-500"
                    }`}
                >
                  {countByStatus(tab)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Documents Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-600">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/75 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <th className="py-3.5 pl-6 pr-4">Document</th>
                <th className="px-4 py-3.5">Category</th>
                <th className="px-4 py-3.5">Property & Tenant</th>
                <th className="px-4 py-3.5">Expiry Date</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="py-3.5 pl-4 pr-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-16 text-center">
                    <FileText className="mx-auto h-10 w-10 text-slate-300" />
                    <p className="mt-3 text-sm font-bold text-slate-700">
                      {documents.length === 0
                        ? "No documents uploaded yet"
                        : "No documents match your search"}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      {documents.length === 0
                        ? 'Click "Upload Document" to add your first record.'
                        : "Try a different search or filter."}
                    </p>
                  </td>
                </tr>
              ) : (
                paginated.map((doc) => (
                  <tr
                    key={doc._id}
                    onClick={() => setViewingDoc(doc)}
                    className="cursor-pointer transition hover:bg-indigo-50/40"
                  >
                    <td className="py-4 pl-6 pr-4">
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                          <FileText className="h-4 w-4" />
                        </span>
                        <div>
                          <p className="font-bold text-slate-900">{doc.title}</p>
                          <p className="text-xs text-slate-400">
                            {doc.fileName || doc.fileType}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-4">
                      <span className="inline-flex rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                        {doc.category}
                      </span>
                    </td>

                    <td className="px-4 py-4">
                      <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                        <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span>{doc.propertyName || "General"}</span>
                      </div>
                      {doc.tenantName && (
                        <p className="mt-0.5 text-xs text-slate-500">
                          Tenant: {doc.tenantName}
                        </p>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-4 py-4 text-xs font-medium text-slate-500">
                      {doc.expiryDate
                        ? new Date(doc.expiryDate).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })
                        : "No Expiry"}
                    </td>

                    <td className="px-4 py-4">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${STATUS_STYLE[doc.status]}`}
                      >
                        {doc.status}
                      </span>
                    </td>

                    <td className="py-4 pl-4 pr-6 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          title="Open / Download Document"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenFile(doc);
                          }}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:text-indigo-600"
                        >
                          {doc.fileUrl.startsWith("data:") ? (
                            <Download className="h-3.5 w-3.5" />
                          ) : (
                            <ExternalLink className="h-3.5 w-3.5" />
                          )}
                          Open
                        </button>
                        <button
                          type="button"
                          title="Edit Document"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditModal(doc);
                          }}
                          className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title="Delete Document"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDelete(doc);
                          }}
                          className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 0 && (
          <div className="flex flex-col gap-3 border-t border-slate-100 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <span className="text-sm text-slate-500">Rows per page:</span>
              <select
                value={itemsPerPage}
                onChange={(e) => {
                  setItemsPerPage(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm outline-none focus:border-indigo-500"
              >
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
              </select>
            </div>

            <p className="text-sm text-slate-500">
              Showing {startIndex + 1} to {Math.min(startIndex + itemsPerPage, filtered.length)} of{" "}
              {filtered.length} documents
            </p>

            {totalPages > 1 && (
              <Pagination className="mx-0 w-auto">
                <PaginationContent>
                  <PaginationItem>
                    <PaginationPrevious
                      href="#"
                      onClick={(e) => {
                        e.preventDefault();
                        setCurrentPage((p) => Math.max(p - 1, 1));
                      }}
                      className={safePage === 1 ? "pointer-events-none opacity-50" : "cursor-pointer"}
                    />
                  </PaginationItem>
                  {Array.from({ length: totalPages }, (_, i) => (
                    <PaginationItem key={i}>
                      <PaginationLink
                        href="#"
                        isActive={safePage === i + 1}
                        onClick={(e) => {
                          e.preventDefault();
                          setCurrentPage(i + 1);
                        }}
                      >
                        {i + 1}
                      </PaginationLink>
                    </PaginationItem>
                  ))}
                  <PaginationItem>
                    <PaginationNext
                      href="#"
                      onClick={(e) => {
                        e.preventDefault();
                        setCurrentPage((p) => Math.min(p + 1, totalPages));
                      }}
                      className={safePage === totalPages ? "pointer-events-none opacity-50" : "cursor-pointer"}
                    />
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
            )}
          </div>
        )}
      </div>

      {/* View Document Details Dialog */}
      <Dialog
        open={!!viewingDoc}
        onOpenChange={(open) => {
          if (!open) setViewingDoc(null);
        }}
      >
        <DialogContent className="overflow-hidden rounded-2xl border-0 bg-white p-0 shadow-2xl sm:max-w-lg">
          {viewingDoc && (
            <>
              <DialogHeader className="border-b border-slate-100 bg-slate-50/80 px-6 py-5">
                <div className="flex items-center gap-3 pr-6">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600">
                    <FileCheck size={22} />
                  </span>
                  <div>
                    <DialogTitle className="text-lg font-bold text-slate-900">
                      {viewingDoc.title}
                    </DialogTitle>
                    <DialogDescription className="mt-0.5 text-xs text-slate-500">
                      {viewingDoc.category} · {viewingDoc.fileName || viewingDoc.fileType}
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              <div className="space-y-4 px-6 py-5">
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div className="space-y-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Property
                    </p>
                    <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                      <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span>{viewingDoc.propertyName || "General"}</span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Tenant
                    </p>
                    <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                      <User className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span>{viewingDoc.tenantName || "—"}</span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Expiry Date
                    </p>
                    <div className="flex items-center gap-1.5 font-medium text-slate-800">
                      <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span>
                        {viewingDoc.expiryDate
                          ? new Date(viewingDoc.expiryDate).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })
                          : "No Expiry"}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Status
                    </p>
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${STATUS_STYLE[viewingDoc.status]}`}
                    >
                      {viewingDoc.status}
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5 rounded-xl border border-indigo-100 bg-indigo-50/40 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-700">
                    <FileText className="h-3.5 w-3.5" />
                    <span>Notes</span>
                  </div>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                    {viewingDoc.notes?.trim()
                      ? viewingDoc.notes
                      : "No additional notes for this document."}
                  </p>
                </div>
              </div>

              <DialogFooter className="flex flex-row flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/50 px-6 py-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleOpenFile(viewingDoc)}
                  className="h-9 cursor-pointer rounded-xl border-slate-200 px-3.5 text-xs font-semibold text-slate-700"
                >
                  {viewingDoc.fileUrl.startsWith("data:") ? (
                    <Download className="mr-1.5 h-3.5 w-3.5" />
                  ) : (
                    <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  Open / Download
                </Button>

                <div className="flex items-center gap-2">

                  <Button
                    type="button"
                    onClick={() => {
                      const target = viewingDoc;
                      setViewingDoc(null);
                      openEditModal(target);
                    }}
                    className="h-9 cursor-pointer rounded-xl bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-700"
                  >
                    <Pencil className="mr-1.5 h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setViewingDoc(null)}
                    className="h-9 cursor-pointer rounded-xl border-slate-200 px-4 text-xs font-semibold text-slate-600"
                  >
                    Close
                  </Button>

                </div>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Upload / Edit Document Dialog */}
      <Dialog
        open={isModalOpen}
        onOpenChange={(open) => {
          setIsModalOpen(open);
          if (!open) {
            setEditingDoc(null);
            setFormError("");
          }
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl border-0 bg-white p-0 shadow-2xl sm:max-w-lg">
          <DialogHeader className="border-b border-slate-100 bg-slate-50/80 px-6 py-5">
            <div className="flex items-center gap-3 pr-6">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600">
                <Upload size={22} />
              </span>
              <div>
                <DialogTitle className="text-lg font-bold text-slate-900">
                  {editingDoc ? "Edit Document" : "Upload Document"}
                </DialogTitle>
                <DialogDescription className="mt-0.5 text-xs text-slate-500">
                  Upload a PDF/image file or paste a document link.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4 px-6 py-5">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Document Title *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Flat 204 Lease Agreement"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                className="mt-1.5 h-10 w-full rounded-xl border border-slate-300 px-3 text-sm font-medium outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  Category *
                </label>
                <select
                  value={formData.category}
                  onChange={(e) =>
                    setFormData({ ...formData, category: e.target.value as DocumentCategory })
                  }
                  className="mt-1.5 h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium outline-none focus:border-indigo-600"
                >
                  {DOCUMENT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  Expiry Date (Optional)
                </label>
                <input
                  type="date"
                  value={formData.expiryDate}
                  onChange={(e) => setFormData({ ...formData, expiryDate: e.target.value })}
                  className="mt-1.5 h-10 w-full rounded-xl border border-slate-300 px-3 text-sm font-medium outline-none focus:border-indigo-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  Property
                </label>
                <select
                  value={formData.propertyName}
                  onChange={(e) => setFormData({ ...formData, propertyName: e.target.value })}
                  className="mt-1.5 h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium outline-none focus:border-indigo-600"
                >
                  <option value="General">General</option>
                  {properties.map((p) => (
                    <option key={p._id ?? p.name} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  Tenant (Optional)
                </label>
                <select
                  value={formData.tenantName}
                  onChange={(e) => setFormData({ ...formData, tenantName: e.target.value })}
                  className="mt-1.5 h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium outline-none focus:border-indigo-600"
                >
                  <option value="">None</option>
                  {tenants.map((t) => (
                    <option key={t._id ?? t.name} value={t.name}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* File Upload or URL */}
            <div className="space-y-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Upload File (PDF / Image, Max 2MB) *
              </label>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx"
                onChange={handleFileChange}
                className="block w-full text-xs text-slate-600 file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-indigo-600 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-indigo-700"
              />
              {formData.fileName && (
                <p className="text-xs font-semibold text-emerald-700">
                  Selected: {formData.fileName}
                </p>
              )}

              <div className="pt-1">
                <label className="block text-[11px] font-semibold text-slate-500">
                  Or paste Document URL:
                </label>
                <input
                  type="text"
                  placeholder="https://drive.google.com/..."
                  value={formData.fileUrl.startsWith("data:") ? "" : formData.fileUrl}
                  onChange={(e) =>
                    setFormData({ ...formData, fileUrl: e.target.value, fileType: "LINK" })
                  }
                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs outline-none focus:border-indigo-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Notes (Optional)
              </label>
              <textarea
                rows={2}
                placeholder="Additional details..."
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                className="mt-1.5 w-full resize-none rounded-xl border border-slate-300 p-3 text-sm outline-none focus:border-indigo-600"
              />
            </div>

            {formError && (
              <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                {formError}
              </p>
            )}

            <DialogFooter className="flex flex-row justify-end gap-2 border-t border-slate-100 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsModalOpen(false)}
                className="cursor-pointer rounded-xl font-bold"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submitting}
                className="cursor-pointer rounded-xl bg-indigo-600 font-bold text-white shadow-md hover:bg-indigo-700"
              >
                {submitting ? "Saving..." : editingDoc ? "Update Document" : "Save Document"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
