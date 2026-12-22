"use client";
// हे Next.js App Router पेज आहे: संबंधित URL वर UI दाखवते आणि API मधून डेटा आणते.

// =============================================================================
// app/(admin)/leases/page.tsx — LEASES & AGREEMENTS
//
// Features:
// - GET/POST/PUT/DELETE /leases — full CRUD
// - Properties, Tenants, Units from MongoDB (dropdowns)
// - React Hook Form + Zod validation
// - Status (Active / Expiring Soon / Expired) auto-computed from End Date
// - View Dialog shows "Expiring in X days" or "Expired X days/months ago"
// - localStorage fallback when server is down
// =============================================================================

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  AlertCircle,
  Building2,
  Calendar,
  Clock,
  FileCheck,
  FileText,
  IndianRupee,
  Loader2,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  RotateCw,
  Search,
  ShieldAlert,
  Trash2,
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
import type { Property } from "../properties/property-utils";

// =============================================================================
// 1. TYPES
// =============================================================================

type LeaseStatus = "Active" | "Expiring Soon" | "Expired";

export type Lease = {
  _id?: string;
  id?: string;
  leaseNumber: string;
  tenantName: string;
  tenantId?: string;
  propertyName: string;
  propertyId?: string;
  unit: string;
  startDate: string;
  endDate: string;
  monthlyRent: number;
  deposit: number;
  rentDueDay?: number;
  terms?: string;
  status: LeaseStatus;
};

type TenantOption = {
  _id?: string;
  name: string;
  propertyName?: string;
  unit?: string;
  monthlyRent?: number;
  securityDeposit?: number;
  moveInDate?: string;
  leaseEndDate?: string;
};

type UnitOption = {
  unitNumber: string;
  wing: string;
  type: string;
  status: string;
};

type ListResponse<T> = T[] | { data?: T[] };
type FormMode = "create" | "edit" | null;

const STATUS_FILTERS = ["All", "Active", "Expiring Soon", "Expired"] as const;
type StatusFilter = (typeof STATUS_FILTERS)[number];

// =============================================================================
// 2. CONSTANTS
// =============================================================================

const LOCAL_STORAGE_KEY = "rental_management_actual_leases";
const EXPIRING_SOON_DAYS = 30;

const STATUS_BADGE_CLASS: Record<LeaseStatus, string> = {
  Active: "bg-emerald-50 text-emerald-700 border-emerald-200",
  "Expiring Soon": "bg-amber-50 text-amber-700 border-amber-200",
  Expired: "bg-slate-100 text-slate-600 border-slate-200",
};

// =============================================================================
// 3. HELPER FUNCTIONS
// =============================================================================

function formatDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getTodayString(): string {
  return formatDate(new Date());
}

function getNextYearString(): string {
  const date = new Date();
  date.setFullYear(date.getFullYear() + 1);
  return formatDate(date);
}

function toDateInput(value?: string): string {
  return (value ?? "").slice(0, 10);
}

function getRecordId(record: unknown): string {
  const r = record as { _id?: unknown; id?: unknown } | null | undefined;
  return String(r?._id ?? r?.id ?? "");
}

function toList<T>(response: ListResponse<T>): T[] {
  return Array.isArray(response) ? response : response?.data ?? [];
}

// End Date varun status tharवto
function getLeaseStatus(endDate: string): LeaseStatus {
  const end = toDateInput(endDate);
  if (end < getTodayString()) return "Expired";

  const limit = new Date();
  limit.setDate(limit.getDate() + EXPIRING_SOON_DAYS);
  if (end <= formatDate(limit)) return "Expiring Soon";

  return "Active";
}

// -------------------------------------------------------------------------
// NEW: Expiry info calculate karto — View Dialog madhe dakhvanyasathi
// "Expiring in 12 days" / "Expired 45 days ago" / "Expired 2 months ago"
// -------------------------------------------------------------------------
function getExpiryInfo(endDate: string): { label: string; className: string } | null {
  const end = new Date(toDateInput(endDate));
  const today = new Date(getTodayString());

  if (isNaN(end.getTime())) return null;

  // Difference in milliseconds -> days
  const diffMs = end.getTime() - today.getTime();
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    // Expired — kiti divas/mahine zaale te dakhva
    const daysAgo = Math.abs(diffDays);
    if (daysAgo >= 60) {
      const months = Math.floor(daysAgo / 30);
      return {
        label: `Expired ${months} month${months > 1 ? "s" : ""} ago`,
        className: "bg-red-50 text-red-700 border-red-200",
      };
    }
    return {
      label: `Expired ${daysAgo} day${daysAgo > 1 ? "s" : ""} ago`,
      className: "bg-red-50 text-red-700 border-red-200",
    };
  }

  if (diffDays === 0) {
    return {
      label: "Expires today!",
      className: "bg-red-50 text-red-700 border-red-200",
    };
  }

  if (diffDays <= EXPIRING_SOON_DAYS) {
    return {
      label: `Expiring in ${diffDays} day${diffDays > 1 ? "s" : ""}`,
      className: "bg-amber-50 text-amber-700 border-amber-200",
    };
  }

  // Active — kiti divas baaki te dakhva
  if (diffDays >= 60) {
    const months = Math.floor(diffDays / 30);
    return {
      label: `${months} month${months > 1 ? "s" : ""} remaining`,
      className: "bg-emerald-50 text-emerald-700 border-emerald-200",
    };
  }
  return {
    label: `${diffDays} day${diffDays > 1 ? "s" : ""} remaining`,
    className: "bg-emerald-50 text-emerald-700 border-emerald-200",
  };
}

function normalizeLease(raw: Lease): Lease {
  const endDate = toDateInput(raw.endDate);
  return {
    ...raw,
    startDate: toDateInput(raw.startDate),
    endDate,
    monthlyRent: Number(raw.monthlyRent) || 0,
    deposit: Number(raw.deposit) || 0,
    rentDueDay: Number(raw.rentDueDay) || 5,
    terms: raw.terms ?? "",
    status: getLeaseStatus(endDate),
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizeUnit(raw: Record<string, unknown>): UnitOption {
  return {
    unitNumber: String(raw.unitNumber ?? raw.unit ?? ""),
    wing: String(raw.wing ?? ""),
    type: String(raw.type ?? ""),
    status: String(raw.status ?? "").toLowerCase(),
  };
}

function writeCache(list: Lease[]) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(list));
  } catch { }
}

function readCache(): Lease[] {
  try {
    const stored = localStorage.getItem(LOCAL_STORAGE_KEY);
    return stored ? (JSON.parse(stored) as Lease[]) : [];
  } catch {
    return [];
  }
}

function inputClass(hasError: boolean): string {
  const base =
    "mt-1.5 h-10 w-full rounded-xl border bg-white px-3 text-sm font-medium outline-none transition-all disabled:bg-slate-50 disabled:text-slate-400";
  return hasError
    ? `${base} border-red-400 bg-red-50/20 focus:ring-2 focus:ring-red-100`
    : `${base} border-slate-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100`;
}

const toNumber = (value: unknown) => (value === "" || value == null ? 0 : Number(value));

// =============================================================================
// 4. ZOD SCHEMA
// =============================================================================

const leaseSchema = z
  .object({
    tenantName: z.string().trim().min(3, "Tenant name must be at least 3 characters"),
    propertyName: z.string().min(1, "Please select a property"),
    unit: z.string().trim().min(1, "Please select a unit"),
    startDate: z.string().min(1, "Start date is required"),
    endDate: z.string().min(1, "End date is required"),
    monthlyRent: z.number().positive("Rent must be greater than 0"),
    deposit: z.number().min(0, "Deposit cannot be negative"),
    rentDueDay: z.number().min(1, "Must be 1-31").max(31, "Must be 1-31"),
    terms: z.string().optional(),
  })
  .refine((data) => !data.startDate || !data.endDate || data.endDate > data.startDate, {
    message: "End date must be after start date",
    path: ["endDate"],
  });

type LeaseFormValues = z.infer<typeof leaseSchema>;

const BLANK_FORM_VALUES: LeaseFormValues = {
  tenantName: "",
  propertyName: "",
  unit: "",
  startDate: "",
  endDate: "",
  monthlyRent: 35000,
  deposit: 100000,
  rentDueDay: 5,
  terms: "",
};

function getEmptyFormValues(propertyName = ""): LeaseFormValues {
  return {
    tenantName: "",
    propertyName,
    unit: "",
    startDate: getTodayString(),
    endDate: getNextYearString(),
    monthlyRent: 35000,
    deposit: 100000,
    rentDueDay: 5,
    terms: "",
  };
}

// =============================================================================
// 5. SMALL UI COMPONENTS
// =============================================================================

function KpiCard({
  label,
  value,
  hint,
  icon,
  iconClass,
  hintClass = "text-slate-500",
}: {
  label: string;
  value: ReactNode;
  hint: string;
  icon: ReactNode;
  iconClass: string;
  hintClass?: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-400">{label}</span>
        <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${iconClass}`}>{icon}</span>
      </div>
      <p className="mt-2 text-2xl font-extrabold text-slate-900">{value}</p>
      <p className={`mt-1 text-xs font-semibold ${hintClass}`}>{hint}</p>
    </div>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <div>
      <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">{label}</label>
      {children}
      {error && <p className="mt-1 text-xs font-semibold text-red-600">{error}</p>}
    </div>
  );
}

// =============================================================================
// 6. MAIN PAGE COMPONENT
// =============================================================================

export default function LeasesPage() {
  // --- Data ---
  const [leases, setLeases] = useState<Lease[]>([]);
  const [propertyRecords, setPropertyRecords] = useState<Property[]>([]);
  const [tenantRecords, setTenantRecords] = useState<TenantOption[]>([]);

  // --- Page state ---
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [pageError, setPageError] = useState("");

  // --- Search, filter, pagination ---
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("All");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  // --- Modals ---
  const [formMode, setFormMode] = useState<FormMode>(null);
  const [editingLease, setEditingLease] = useState<Lease | null>(null);
  const [viewingLease, setViewingLease] = useState<Lease | null>(null);
  const [renewingId, setRenewingId] = useState<string | null>(null);
  const [formError, setFormError] = useState("");

  // --- Units for selected property ---
  const [unitOptions, setUnitOptions] = useState<UnitOption[]>([]);
  const [unitsLoading, setUnitsLoading] = useState(false);
  const [unitError, setUnitError] = useState("");

  const propertyNames = Array.from(
    new Map(
      propertyRecords
        .map((property) => property.name?.trim())
        .filter((name): name is string => Boolean(name))
        .map((name) => [name.toLowerCase(), name]),
    ).values(),
  );

  // --- React Hook Form ---
  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LeaseFormValues>({
    resolver: zodResolver(leaseSchema),
    defaultValues: BLANK_FORM_VALUES,
  });

  const selectedPropertyName = useWatch({ control, name: "propertyName" });
  const selectedUnit = useWatch({ control, name: "unit" });

  // =========================================================================
  // FETCH LEASES
  // =========================================================================
  const fetchLeases = useCallback(async () => {
    const response = await api.get<ListResponse<Lease>>("/leases");
    const list = toList(response).map(normalizeLease);
    setLeases(list);
    writeCache(list);
  }, []);

  // =========================================================================
  // LOAD ALL DATA (properties + tenants + leases)
  // =========================================================================
  const loadData = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      setPageError("");

      const [propertiesResult, tenantsResult, leasesResult] = await Promise.allSettled([
        api.get<ListResponse<Property>>("/properties"),
        api.get<ListResponse<TenantOption>>("/tenants"),
        fetchLeases(),
      ]);

      if (propertiesResult.status === "fulfilled") {
        setPropertyRecords(toList(propertiesResult.value));
      }
      if (tenantsResult.status === "fulfilled") {
        setTenantRecords(toList(tenantsResult.value).filter((t) => Boolean(t?.name)));
      }
      if (leasesResult.status === "rejected") {
        setLeases(readCache().map(normalizeLease));
        setPageError("Unable to connect to the server. Showing last saved data.");
      }

      setLoading(false);
      setRefreshing(false);
    },
    [fetchLeases],
  );

  useEffect(() => {
    // Load remote data when the page mounts; the loader updates async request state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData();
  }, [loadData]);

  // =========================================================================
  // LOAD UNITS when property changes (only when modal is open)
  // =========================================================================
  useEffect(() => {
    const targetName = (selectedPropertyName ?? "").trim().toLowerCase();
    const property = propertyRecords.find((p) => p.name.trim().toLowerCase() === targetName);
    const propertyId = getRecordId(property);

    if (!formMode || !propertyId) {
      // Clear form-local data when the modal or selected property is cleared.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setUnitOptions([]);
      setUnitsLoading(false);
      return;
    }

    let cancelled = false;
    setUnitsLoading(true);
    setUnitError("");

    api
      .get<ListResponse<Record<string, unknown>>>(`/properties/${propertyId}/units`)
      .then((response) => {
        if (cancelled) return;
        setUnitOptions(toList(response).map(normalizeUnit).filter((u) => u.unitNumber));
      })
      .catch((error) => {
        if (cancelled) return;
        console.error("Units fetch error:", error);
        setUnitOptions([]);
        setUnitError("Failed to load units.");
      })
      .finally(() => {
        if (!cancelled) setUnitsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [formMode, selectedPropertyName, propertyRecords]);

  // --- Selectable units (vacant + current edit unit) ---
  const currentEditUnit =
    formMode === "edit" && editingLease?.propertyName === selectedPropertyName ? editingLease.unit : null;
  const currentSelectedUnit = (selectedUnit ?? "").trim();

  const baseSelectableUnits = unitOptions.filter(
    (unit) =>
      unit.status === "vacant" ||
      unit.unitNumber === currentEditUnit ||
      unit.unitNumber.trim().toLowerCase() === currentSelectedUnit.toLowerCase(),
  );

  const selectableUnits =
    currentSelectedUnit &&
      !baseSelectableUnits.some((u) => u.unitNumber.trim().toLowerCase() === currentSelectedUnit.toLowerCase())
      ? [{ unitNumber: currentSelectedUnit, wing: "", type: "Assigned Unit", status: "occupied" }, ...baseSelectableUnits]
      : baseSelectableUnits;

  const propertySelectOptions =
    Array.from(
      new Map(
        [
          ...(selectedPropertyName ? [selectedPropertyName] : []),
          ...propertyNames,
        ]
          .map((name) => name?.trim())
          .filter((name): name is string => Boolean(name))
          .map((name) => [name.toLowerCase(), name]),
      ).values(),
    );

  const tenants = Array.from(
    new Map(
      tenantRecords
        .map((tenant) => tenant.name?.trim())
        .filter((name): name is string => Boolean(name))
        .map((name) => [name.toLowerCase(), name]),
    ).values(),
  );
  const tenantOptions = Array.from(
    new Map(
      [
        ...(formMode === "edit" && editingLease
          ? [editingLease.tenantName]
          : []),
        ...tenants,
      ]
        .map((name) => name?.trim())
        .filter((name): name is string => Boolean(name))
        .map((name) => [name.toLowerCase(), name]),
    ).values(),
  );

  // =========================================================================
  // AUTO-FILL when tenant is selected (only in create mode)
  // =========================================================================
  const handleTenantSelect = (tenantName: string) => {
    if (formMode !== "create") return;
    const match = tenantRecords.find((t) => t.name.trim().toLowerCase() === tenantName.trim().toLowerCase());
    if (!match) return;

    if (match.propertyName) {
      const matchedProp = propertyRecords.find((p) => p.name.trim().toLowerCase() === match.propertyName!.trim().toLowerCase());
      setValue("propertyName", matchedProp ? matchedProp.name : match.propertyName.trim(), { shouldValidate: true });
    }
    if (match.unit) setValue("unit", match.unit.trim(), { shouldValidate: true });
    if (typeof match.monthlyRent === "number" && match.monthlyRent > 0) setValue("monthlyRent", match.monthlyRent, { shouldValidate: true });
    if (typeof match.securityDeposit === "number" && match.securityDeposit >= 0) setValue("deposit", match.securityDeposit, { shouldValidate: true });
    if (match.moveInDate && /^\d{4}-\d{2}-\d{2}/.test(match.moveInDate)) setValue("startDate", toDateInput(match.moveInDate), { shouldValidate: true });
    if (match.leaseEndDate && /^\d{4}-\d{2}-\d{2}/.test(match.leaseEndDate)) setValue("endDate", toDateInput(match.leaseEndDate), { shouldValidate: true });
  };

  // =========================================================================
  // OPEN / CLOSE MODALS
  // =========================================================================
  const openCreateModal = () => {
    reset(getEmptyFormValues(propertyNames[0] ?? ""));
    setEditingLease(null);
    setFormError("");
    setFormMode("create");
  };

  const openEditModal = (lease: Lease) => {
    reset({
      tenantName: lease.tenantName,
      propertyName: lease.propertyName,
      unit: lease.unit,
      startDate: lease.startDate,
      endDate: lease.endDate,
      monthlyRent: lease.monthlyRent,
      deposit: lease.deposit,
      rentDueDay: lease.rentDueDay ?? 5,
      terms: lease.terms ?? "",
    });
    setEditingLease(lease);
    setFormError("");
    setFormMode("edit");
  };

  const closeModal = () => {
    setFormMode(null);
    setEditingLease(null);
    setFormError("");
  };

  // =========================================================================
  // SUBMIT FORM (Create or Edit)
  // =========================================================================
  const onSubmit = async (data: LeaseFormValues) => {
    setFormError("");

    const matchedTenant = tenantRecords.find((t) => t.name === data.tenantName.trim());
    const matchedProperty = propertyRecords.find((p) => p.name === data.propertyName);

    const payload = {
      tenantName: data.tenantName.trim(),
      ...(matchedTenant?._id ? { tenantId: matchedTenant._id } : {}),
      propertyName: data.propertyName,
      ...(getRecordId(matchedProperty) ? { propertyId: getRecordId(matchedProperty) } : {}),
      unit: data.unit.trim(),
      startDate: data.startDate,
      endDate: data.endDate,
      monthlyRent: data.monthlyRent,
      deposit: data.deposit,
      rentDueDay: data.rentDueDay,
      terms: (data.terms ?? "").trim(),
      status: getLeaseStatus(data.endDate),
    };

    try {
      if (formMode === "edit") {
        const id = getRecordId(editingLease);
        if (!id) { setFormError("Lease ID not found."); return; }
        await api.put(`/leases/${id}`, payload);
      } else {
        await api.post("/leases", payload);
      }
    } catch (error) {
      console.error("Lease save error:", error);
      setFormError("Error while saving. Please try again.");
      return;
    }

    closeModal();
    fetchLeases().catch(() => {
      setPageError("Saved successfully but list didn't refresh. Click Refresh.");
    });
  };

  // =========================================================================
  // RENEW LEASE (+1 Year)
  // =========================================================================
  const handleRenewLease = async (lease: Lease) => {
    const id = getRecordId(lease);
    if (!id) return;

    const baseDate = lease.status === "Expired" ? new Date() : new Date(lease.endDate);
    const nextEnd = isNaN(baseDate.getTime()) ? new Date() : new Date(baseDate);
    nextEnd.setFullYear(nextEnd.getFullYear() + 1);
    const newEndDate = formatDate(nextEnd);

    if (!confirm(`Renew lease ${lease.leaseNumber} until ${newEndDate}?`)) return;

    try {
      setRenewingId(id);
      await api.put(`/leases/${id}`, { endDate: newEndDate, status: getLeaseStatus(newEndDate) });
      await fetchLeases();
      setViewingLease((prev) =>
        prev && getRecordId(prev) === id
          ? { ...prev, endDate: newEndDate, status: getLeaseStatus(newEndDate) }
          : prev,
      );
    } catch (error) {
      console.error("Lease renew error:", error);
      setPageError(`Failed to renew ${lease.leaseNumber}.`);
    } finally {
      setRenewingId(null);
    }
  };

  // =========================================================================
  // PRINT LEASE
  // =========================================================================
  const handlePrintLease = (lease: Lease) => {
    if (typeof window === "undefined") return;
    const printWin = window.open("", "_blank", "width=800,height=900");
    if (!printWin) { alert("Please allow pop-ups to print."); return; }

    const termsText = lease.terms?.trim()
      ? escapeHtml(lease.terms)
      : "Standard monthly rent to be paid on or before the due date.";

    printWin.document.write(`<!DOCTYPE html><html><head><title>Lease - ${escapeHtml(lease.leaseNumber)}</title>
      <style>body{font-family:Arial,sans-serif;padding:40px;color:#1e293b;line-height:1.6}.header{border-bottom:2px solid #4f46e5;padding-bottom:16px;margin-bottom:24px;display:flex;justify-content:space-between;align-items:center}.title{font-size:24px;font-weight:bold;margin:0}.badge{background:#eef2ff;color:#4338ca;padding:6px 12px;border-radius:6px;font-weight:bold;font-size:13px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:24px}.box{background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:14px}.label{font-size:11px;text-transform:uppercase;color:#64748b;font-weight:bold;margin-bottom:4px}.value{font-size:15px;font-weight:bold;color:#0f172a}.terms{background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:16px;white-space:pre-wrap;margin-bottom:40px}.signatures{display:flex;justify-content:space-between;margin-top:60px}.sig-line{width:220px;border-top:1px solid #475569;padding-top:8px;font-size:13px;font-weight:bold;text-align:center}</style></head><body>
      <div class="header"><div><h1 class="title">RESIDENTIAL LEASE AGREEMENT</h1><p style="margin:4px 0 0;color:#64748b;font-size:13px">Lease ID: ${escapeHtml(lease.leaseNumber)}</p></div><span class="badge">${escapeHtml(lease.status)}</span></div>
      <div class="grid"><div class="box"><div class="label">Tenant</div><div class="value">${escapeHtml(lease.tenantName)}</div></div><div class="box"><div class="label">Property & Unit</div><div class="value">${escapeHtml(lease.propertyName)} — ${escapeHtml(lease.unit)}</div></div><div class="box"><div class="label">Period</div><div class="value">${escapeHtml(lease.startDate)} to ${escapeHtml(lease.endDate)}</div></div><div class="box"><div class="label">Rent / Due Day</div><div class="value">₹${lease.monthlyRent.toLocaleString("en-IN")} (Day ${lease.rentDueDay ?? 5})</div></div><div class="box"><div class="label">Deposit</div><div class="value">₹${lease.deposit.toLocaleString("en-IN")}</div></div></div>
      <div class="label" style="margin-bottom:8px">Terms & Conditions</div><div class="terms">${termsText}</div>
      <div class="signatures"><div class="sig-line">Landlord Signature</div><div class="sig-line">Tenant (${escapeHtml(lease.tenantName)})</div></div>
      <script>window.onload=function(){window.print()}</script></body></html>`);
    printWin.document.close();
  };

  // =========================================================================
  // DELETE LEASE
  // =========================================================================
  const handleDeleteLease = async (lease: Lease) => {
    const id = getRecordId(lease);
    if (!id) return;
    if (!confirm(`Delete lease ${lease.leaseNumber}?`)) return;

    try {
      await api.delete(`/leases/${id}`);
      const updated = leases.filter((l) => getRecordId(l) !== id);
      setLeases(updated);
      writeCache(updated);
    } catch (error) {
      console.error("Delete error:", error);
      setPageError(`Failed to delete ${lease.leaseNumber}.`);
    }
  };

  // =========================================================================
  // FILTER + PAGINATION
  // =========================================================================
  const query = search.trim().toLowerCase();

  const filteredLeases = leases.filter((lease) => {
    const matchesSearch =
      !query ||
      [lease.tenantName, lease.propertyName, lease.leaseNumber, lease.unit].some((v) =>
        (v ?? "").toLowerCase().includes(query),
      );
    const matchesStatus = statusFilter === "All" || lease.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const totalPages = Math.ceil(filteredLeases.length / itemsPerPage);
  const safePage = totalPages > 0 ? Math.min(currentPage, totalPages) : 1;
  const startIndex = (safePage - 1) * itemsPerPage;
  const paginatedLeases = filteredLeases.slice(startIndex, startIndex + itemsPerPage);

  // =========================================================================
  // KPI COUNTS
  // =========================================================================
  const activeCount = leases.filter((l) => l.status === "Active").length;
  const expiringCount = leases.filter((l) => l.status === "Expiring Soon").length;
  const expiredCount = leases.filter((l) => l.status === "Expired").length;
  const totalMonthlyRent = leases.filter((l) => l.status !== "Expired").reduce((sum, l) => sum + l.monthlyRent, 0);

  // =========================================================================
  // LOADING STATE
  // =========================================================================
  if (loading) {
    return (
      <div className="flex min-h-[400px] flex-col items-center justify-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
        <p className="text-sm font-bold text-slate-600">Loading leases...</p>
      </div>
    );
  }

  // =========================================================================
  // UI
  // =========================================================================
  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-4 font-sans sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Leases & Agreements</h1>
          <p className="mt-1 text-sm font-medium text-slate-500">{leases.length} Total Contracts</p>
        </div>
        <div className="flex items-center gap-2.5">
          <Button variant="outline" onClick={() => loadData(true)} disabled={refreshing} className="gap-2 border-slate-300 bg-white font-bold text-slate-700 shadow-2xs hover:bg-slate-50">
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} /> Refresh
          </Button>
          <Button onClick={openCreateModal} className="gap-2 bg-indigo-600 font-bold text-white shadow-md hover:bg-indigo-700">
            <Plus className="h-4 w-4" /> Create Lease
          </Button>
        </div>
      </div>

      {/* Error Banner */}
      {pageError && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="flex-1">{pageError}</span>
          <button onClick={() => setPageError("")} className="text-amber-600 hover:text-amber-800"><X className="h-4 w-4" /></button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <KpiCard label="Active Leases" value={activeCount} hint="Ongoing agreements" icon={<FileCheck className="h-4 w-4" />} iconClass="bg-emerald-100 text-emerald-600" />
        <KpiCard label="Expiring Soon" value={expiringCount} hint={`Within ${EXPIRING_SOON_DAYS} days`} hintClass="text-amber-800" icon={<Clock className="h-4 w-4" />} iconClass="bg-amber-100 text-amber-600" />
        <KpiCard label="Expired" value={expiredCount} hint="Lease period ended" icon={<ShieldAlert className="h-4 w-4" />} iconClass="bg-slate-100 text-slate-600" />
        <KpiCard label="Monthly Rent" value={`₹${totalMonthlyRent.toLocaleString("en-IN")}`} hint="Active + expiring / month" icon={<IndianRupee className="h-4 w-4" />} iconClass="bg-indigo-100 text-indigo-600" />
      </div>

      {/* Search + Filter */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <input type="text" placeholder="Search tenant, property, unit or lease number..." value={search}
            onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }}
            className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-4 text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-2">
          {STATUS_FILTERS.map((status) => (
            <button key={status} onClick={() => { setStatusFilter(status); setCurrentPage(1); }}
              className={`cursor-pointer rounded-xl px-3 py-2 text-xs font-bold transition-all ${statusFilter === status ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}
            >{status}</button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="border-b border-slate-200 bg-slate-50/75 text-xs font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-6 py-4">Tenant</th>
                <th className="px-6 py-4">Property & Unit</th>
                <th className="px-6 py-4">Period</th>
                <th className="px-6 py-4">Rent</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {filteredLeases.length === 0 ? (
                <tr><td colSpan={7} className="px-6 py-12 text-center text-slate-400">
                  {leases.length === 0 ? 'No leases yet. Click "Create Lease" to add one.' : "No leases match your search."}
                </td></tr>
              ) : (
                paginatedLeases.map((lease) => {
                  const id = getRecordId(lease);
                  const canRenew = lease.status === "Expiring Soon" || lease.status === "Expired";
                  return (
                    <tr key={id || lease.leaseNumber} onClick={() => setViewingLease(lease)} className="cursor-pointer transition-colors hover:bg-indigo-50/40">

                      <td className="px-6 py-4 text-slate-900">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-bold text-indigo-700">{lease.tenantName.charAt(0).toUpperCase()}</div>
                          <span className="font-semibold">{lease.tenantName}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-semibold text-slate-800">{lease.propertyName}</p>
                        <p className="text-xs font-bold text-slate-400">{lease.unit}</p>
                      </td>
                      <td className="px-6 py-4 text-xs font-semibold text-slate-800 whitespace-nowrap">
                        {lease.startDate}<span className="mx-1 text-slate-400">→</span>{lease.endDate}
                      </td>
                      <td className="px-6 py-4 font-bold text-slate-900 whitespace-nowrap">₹{lease.monthlyRent.toLocaleString("en-IN")}</td>
                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${STATUS_BADGE_CLASS[lease.status]}`}>{lease.status}</span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {canRenew && (
                            <button type="button" title="Renew (+1 Year)" disabled={renewingId === id}
                              onClick={(e) => { e.stopPropagation(); handleRenewLease(lease); }}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50">
                              <RotateCw className={`h-3.5 w-3.5 ${renewingId === id ? "animate-spin" : ""}`} /> Renew
                            </button>
                          )}
                          <button type="button" title="Edit" onClick={(e) => { e.stopPropagation(); openEditModal(lease); }}
                            className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600"><Pencil className="h-4 w-4" /></button>
                          <button type="button" title="Delete" onClick={(e) => { e.stopPropagation(); handleDeleteLease(lease); }}
                            className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 0 && (
          <div className="flex flex-col gap-3 border-t border-slate-100 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <span className="text-sm text-slate-500">Rows:</span>
              <select value={itemsPerPage} onChange={(e) => { setItemsPerPage(Number(e.target.value)); setCurrentPage(1); }}
                className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm outline-none focus:border-indigo-500">
                <option value={5}>5</option><option value={10}>10</option><option value={20}>20</option><option value={50}>50</option>
              </select>
            </div>
            <p className="text-sm text-slate-500">
              {startIndex + 1}–{Math.min(startIndex + itemsPerPage, filteredLeases.length)} of {filteredLeases.length}
            </p>
            {totalPages > 1 && (
              <Pagination className="mx-0 w-auto">
                <PaginationContent>
                  <PaginationItem>
                    <PaginationPrevious href="#" onClick={(e) => { e.preventDefault(); setCurrentPage((p) => Math.max(p - 1, 1)); }}
                      className={safePage === 1 ? "pointer-events-none opacity-50" : "cursor-pointer"} />
                  </PaginationItem>
                  {Array.from({ length: totalPages }, (_, i) => (
                    <PaginationItem key={i}>
                      <PaginationLink href="#" isActive={safePage === i + 1} onClick={(e) => { e.preventDefault(); setCurrentPage(i + 1); }}>{i + 1}</PaginationLink>
                    </PaginationItem>
                  ))}
                  <PaginationItem>
                    <PaginationNext href="#" onClick={(e) => { e.preventDefault(); setCurrentPage((p) => Math.min(p + 1, totalPages)); }}
                      className={safePage === totalPages ? "pointer-events-none opacity-50" : "cursor-pointer"} />
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
            )}
          </div>
        )}
      </div>

      {/* =================== VIEW LEASE DIALOG =================== */}
      <Dialog open={!!viewingLease} onOpenChange={(open) => { if (!open) setViewingLease(null); }}>
        <DialogContent className="sm:max-w-lg border-0 bg-white p-0 shadow-2xl rounded-2xl overflow-hidden">
          {viewingLease && (() => {
            // Calculate expiry info for this lease
            const expiryInfo = getExpiryInfo(viewingLease.endDate);
            return (
              <>
                <DialogHeader className="border-b border-slate-100 bg-slate-50/80 px-6 py-5">
                  <div className="flex items-center gap-3 pr-6">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600">
                      <FileCheck size={22} />
                    </div>
                    <div>
                      <DialogTitle className="text-lg font-bold text-slate-900">{viewingLease.leaseNumber}</DialogTitle>
                      <DialogDescription className="mt-0.5 text-xs text-slate-500">{viewingLease.propertyName} · {viewingLease.unit}</DialogDescription>
                    </div>
                  </div>
                </DialogHeader>

                <div className="space-y-4 px-6 py-5 max-h-[70vh] overflow-y-auto">
                  {/* Rent + Status + Expiry Info */}
                  <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-medium text-slate-500">Monthly Rent</p>
                        <p className="mt-0.5 text-2xl font-bold text-slate-900">₹{viewingLease.monthlyRent.toLocaleString("en-IN")}</p>
                        <p className="text-xs text-slate-500">Deposit: ₹{viewingLease.deposit.toLocaleString("en-IN")}</p>
                      </div>
                      <span className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${STATUS_BADGE_CLASS[viewingLease.status]}`}>
                        {viewingLease.status}
                      </span>
                    </div>

                    {/* NEW: Expiry countdown / expired ago info */}
                    {expiryInfo && (
                      <div className={`mt-3 flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold ${expiryInfo.className}`}>
                        {viewingLease.status === "Expired" ? (
                          <ShieldAlert className="h-4 w-4 shrink-0" />
                        ) : viewingLease.status === "Expiring Soon" ? (
                          <Clock className="h-4 w-4 shrink-0" />
                        ) : (
                          <FileCheck className="h-4 w-4 shrink-0" />
                        )}
                        {expiryInfo.label}
                      </div>
                    )}
                  </div>

                  {/* Details Grid */}
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div className="space-y-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Tenant</p>
                      <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                        <User className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span>{viewingLease.tenantName}</span>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Property & Unit</p>
                      <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                        <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span>{viewingLease.propertyName} ({viewingLease.unit})</span>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Contract Period</p>
                      <div className="flex items-center gap-1.5 font-medium text-slate-800">
                        <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span>{viewingLease.startDate} → {viewingLease.endDate}</span>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Rent Due Day</p>
                      <p className="font-medium text-slate-800">Day {viewingLease.rentDueDay ?? 5} of every month</p>
                    </div>
                  </div>

                  {/* Terms */}
                  <div className="space-y-1.5 rounded-xl border border-indigo-100 bg-indigo-50/40 p-3.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-700">
                      <FileText className="h-3.5 w-3.5" />
                      <span>Terms & Conditions</span>
                    </div>
                    <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                      {viewingLease.terms?.trim() ? viewingLease.terms : "Standard residential lease terms apply."}
                    </p>
                  </div>
                </div>

                <DialogFooter className="flex flex-row flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/50 px-6 py-4">
                  <div className="flex items-center gap-2">
                    <Button type="button" onClick={() => { const t = viewingLease; setViewingLease(null); openEditModal(t); }}
                      className="h-9 rounded-xl bg-indigo-600 px-4 mb-4 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer">
                      <Pencil className="mr-1.5 h-3.5 w-3.5" /> Edit
                    </Button>
                    <Button type="button" variant="outline" onClick={() => handlePrintLease(viewingLease)}
                      className="h-9 rounded-xl border-slate-200 px-3.5 mb-4 text-xs font-semibold text-slate-700 cursor-pointer">
                      <Printer className="mr-1.5 h-3.5 w-3.5" /> Print
                    </Button>
                    {/* <Button type="button" variant="outline" disabled={renewingId === getRecordId(viewingLease)}
                      onClick={() => handleRenewLease(viewingLease)}
                      className="h-9 rounded-xl border-emerald-200 bg-emerald-50 px-3.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer">
                      <RotateCw className="mr-1.5 h-3.5 w-3.5" /> Renew (+1 Yr)
                    </Button> */}
                  </div>
                  <div className="flex items-center gap-2">

                  </div>
                </DialogFooter>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* =================== CREATE / EDIT MODAL =================== */}
      <Dialog open={!!formMode} onOpenChange={(open) => { if (!open) closeModal(); }}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto border-0 bg-white p-0 shadow-2xl rounded-2xl">
          <DialogHeader className="border-b border-slate-100 bg-slate-50/80 px-6 py-5">
            <div className="flex items-center gap-3 pr-6">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600"><FileCheck size={22} /></div>
              <div>
                {formMode === "edit" && editingLease && (
                  <span className="inline-block rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-amber-700">Edit · {editingLease.leaseNumber}</span>
                )}
                <DialogTitle className="text-lg font-bold text-slate-900">
                  {formMode === "edit" ? "Update Lease" : "Create New Lease"}
                </DialogTitle>
                <DialogDescription className="mt-0.5 text-xs text-slate-500">
                  {formMode === "edit" ? "Modify lease details." : "Select a tenant to auto-fill details."}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 px-6 py-5">
            {/* Tenant */}
            <Field label="Tenant *" error={errors.tenantName?.message}>
              {tenantOptions.length > 0 ? (
                <select {...register("tenantName", { onChange: (e) => handleTenantSelect(e.target.value) })} className={inputClass(!!errors.tenantName)}>
                  <option value="">Select a tenant</option>
                  {tenantOptions.map((name) => (<option key={name} value={name}>{name}</option>))}
                </select>
              ) : (
                <input type="text" placeholder="e.g. Ramesh Kulkarni" {...register("tenantName")} className={inputClass(!!errors.tenantName)} />
              )}
            </Field>

            {/* Property + Unit */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Property *" error={errors.propertyName?.message}>
                <Controller name="propertyName" control={control}
                  render={({ field }) => (
                    <select {...field} onChange={(e) => { field.onChange(e); setValue("unit", ""); }} className={inputClass(!!errors.propertyName)}>
                      <option value="">Select property</option>
                      {propertySelectOptions.map((name) => (<option key={name} value={name}>{name}</option>))}
                    </select>
                  )} />
              </Field>
              <Field label="Unit *" error={errors.unit?.message}>
                <Controller name="unit" control={control}
                  render={({ field }) => (
                    <select {...field} disabled={unitsLoading || !selectedPropertyName} className={inputClass(!!errors.unit)}>
                      <option value="">{unitsLoading ? "Loading..." : "Select unit"}</option>
                      {selectableUnits.map((u) => (
                        <option key={u.unitNumber} value={u.unitNumber}>
                          {u.unitNumber}{u.wing ? ` · ${u.wing}` : ""}{u.type ? ` · ${u.type}` : ""}
                        </option>
                      ))}
                    </select>
                  )} />
                {!unitsLoading && !unitError && selectedPropertyName && selectableUnits.length === 0 && (
                  <p className="mt-1 text-xs font-semibold text-amber-600">No vacant units.</p>
                )}
                {unitError && <p className="mt-1 text-xs font-semibold text-red-600">{unitError}</p>}
              </Field>
            </div>

            {/* Dates */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Start Date *" error={errors.startDate?.message}>
                <input type="date" {...register("startDate")} className={inputClass(!!errors.startDate)} />
              </Field>
              <Field label="End Date *" error={errors.endDate?.message}>
                <input type="date" {...register("endDate")} className={inputClass(!!errors.endDate)} />
              </Field>
            </div>

            {/* Rent + Deposit + Due Day */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field label="Rent (₹) *" error={errors.monthlyRent?.message}>
                <input type="number" min={0} placeholder="40000" {...register("monthlyRent", { setValueAs: toNumber })} className={inputClass(!!errors.monthlyRent)} />
              </Field>
              <Field label="Deposit (₹) *" error={errors.deposit?.message}>
                <input type="number" min={0} placeholder="120000" {...register("deposit", { setValueAs: toNumber })} className={inputClass(!!errors.deposit)} />
              </Field>
              <Field label="Due Day *" error={errors.rentDueDay?.message}>
                <input type="number" min={1} max={31} placeholder="5" {...register("rentDueDay", { setValueAs: toNumber })} className={inputClass(!!errors.rentDueDay)} />
              </Field>
            </div>

            {/* Terms */}
            <Field label="Terms (Optional)" error={errors.terms?.message}>
              <textarea rows={3} placeholder="e.g. 1 month notice, no pets..."
                {...register("terms")}
                className="mt-1.5 w-full resize-none rounded-xl border border-slate-300 bg-white p-3 text-sm font-medium outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100" />
            </Field>

            {formError && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{formError}</p>}

            <DialogFooter className="flex flex-row justify-end gap-2 border-t border-slate-100 pt-4">
              <Button type="button" variant="outline" onClick={closeModal} className="rounded-xl font-bold cursor-pointer">Cancel</Button>
              <Button type="submit" disabled={isSubmitting}
                className={`rounded-xl font-bold text-white shadow-md cursor-pointer ${formMode === "edit" ? "bg-amber-500 hover:bg-amber-600" : "bg-indigo-600 hover:bg-indigo-700"}`}>
                {isSubmitting ? "Saving..." : formMode === "edit" ? "Update Lease" : "Create Agreement"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}