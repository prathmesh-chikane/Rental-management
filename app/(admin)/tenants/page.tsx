"use client";
// हे Next.js App Router पेज आहे: संबंधित URL वर UI दाखवते आणि API मधून डेटा आणते.

// =============================================================================
// app/(admin)/tenants/page.tsx — TENANTS DIRECTORY
//
// Ha page kay karto:
//  1. Tenants chi list dakhavto (search, status filter, pagination)
//  2. Row var click kelyavar tenant chi purna mahiti (View dialog) dakhavto
//  3. "Add New Tenant" / Edit sathi 4-step form (page chya aat) dakhavto
//  4. Tenant delete karto
//  5. Data MongoDB (API) madhun yeto. Server band asel tarach localStorage cha cache vaprto
//
// File che sections:
//  1. Types          2. Constants      3. Helper functions
//  4. Small UI parts 5. Main page      6. UI (JSX)
// =============================================================================

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileCheck,
  FileText,
  Loader2,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  User,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { cleanProperty, type Property } from "../properties/property-utils";

// =============================================================================
// 1. TYPES
// =============================================================================

// Database madhla ek tenant
export type Tenant = {
  _id: string;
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
  status: "active" | "inactive";
  notes: string;
};

// Tenant save karatana backend la pathavaycha data (_id nasto)
type TenantPayload = Omit<Tenant, "_id">;

// Step 2 madhe dakhvlelya property card sathi data
type PropertyOption = {
  id: string;
  name: string;
  location: string;
  totalUnits: number;
  occupied: number;
  vacant: number;
  suggestedRent: number;
  isAvailable: boolean;
};

// Ek unit (flat / shop), backend jasa pathavto tasa
type UnitOption = {
  unitNumber: string;
  wing: string;
  type: string;
  status: string; // "vacant" | "occupied" | "maintenance"
};

// =============================================================================
// 2. CONSTANTS
// =============================================================================

const LOCAL_STORAGE_KEY = "rental_management_actual_tenants";

// Form cha survatiche (khali) values. Kuthlahi demo data nahi.
const INITIAL_FORM = {
  name: "",
  email: "",
  phone: "",
  emergencyContact: "",
  propertyName: "",
  unit: "",
  wing: "",
  monthlyRent: "",
  securityDeposit: "",
  moveInDate: "",
  leaseEndDate: "",
  aadhaarNumber: "",
  policeVerification: "Pending",
  status: "active" as "active" | "inactive",
  notes: "",
};

type TenantForm = typeof INITIAL_FORM;

// 4 steps chi list (upar stepper madhe dakhavnyasathi)
const STEPS = [
  { num: 1, title: "1. Personal Info", desc: "Full name & contact" },
  { num: 2, title: "2. Available Property", desc: "Select vacant property" },
  { num: 3, title: "3. Rent & Duration", desc: "Monthly rent & term" },
  { num: 4, title: "4. Verification & KYC", desc: "Aadhaar & police status" },
];

// =============================================================================
// 3. HELPER FUNCTIONS
// =============================================================================

// ---- 3A. localStorage (server band asel tevha vaprayche cache) ----

function saveToLocal(list: Tenant[]) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // storage full asel tar ignore kara
  }
}

function readFromLocal(): Tenant[] {
  try {
    const stored = localStorage.getItem(LOCAL_STORAGE_KEY);
    return stored ? (JSON.parse(stored) as Tenant[]) : [];
  } catch {
    return [];
  }
}

// ---- 3B. Real MongoDB id aahe ka te tapasto ----
// Real id asa distto: 64f1a2b3c4d5e6f7a8b9c0d1 (24 hex characters)
const isRealId = (id: string) => /^[a-f0-9]{24}$/i.test(id);

// ---- 3C. Aadhaar validation ----
// Verhoeff checksum tables (Aadhaar chya shevtcha 12va digit tapasnyasathi UIDAI hich algorithm vapart)
const VERHOEFF_D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];
const VERHOEFF_P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

function passesVerhoeff(num: string): boolean {
  let c = 0;
  const digits = num.split("").reverse().map(Number);
  for (let i = 0; i < digits.length; i++) {
    c = VERHOEFF_D[c][VERHOEFF_P[i % 8][digits[i]]];
  }
  return c === 0;
}

// Fakta digits thevto (max 12) aani "1234 5678 9012" asa dakhavto
function formatAadhaar(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 12);
  return digits.replace(/(\d{4})(?=\d)/g, "$1 ").trim();
}

// Error message deto. Aadhaar barobar asel tar "" (rikama) deto.
function getAadhaarError(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (digits.length === 0) return "Aadhaar number is required.";
  if (/^XXXX-XXXX-\d{4}$/i.test(value.trim())) return "";
  if (digits.length !== 12)
    return `Aadhaar must be exactly 12 digits (you entered ${digits.length}).`;
  if (!/^[2-9]/.test(digits)) return "Aadhaar number cannot start with 0 or 1.";
  if (!passesVerhoeff(digits))
    return "This is not a valid Aadhaar number.";
  return "";
}

// ---- 3D. Phone number saaf karto: +91 / 0 / space / dash kadhun 10 digits deto ----
function cleanPhone(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits;
}

// ---- 3E. Styling helpers ----

// Input box chi styling. Error asel tar laal border.
function inputClass(hasError: boolean): string {
  const base =
    "mt-2 h-12 w-full rounded-xl border px-4 text-base font-medium text-slate-900 outline-none transition";
  return hasError
    ? `${base} border-rose-400 bg-rose-50/30 focus:border-rose-500`
    : `${base} border-slate-300 bg-white focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20`;
}

// Police verification badge cha rang
function verificationClass(status: string): string {
  if (status === "Verified") return "bg-emerald-50 text-emerald-700";
  if (status === "In Progress") return "bg-sky-50 text-sky-700";
  return "bg-amber-50 text-amber-700";
}

// =============================================================================
// 4. SMALL UI PARTS
// =============================================================================

// Label + input + error message ek jaga. Form madhe vaparla aahe.
function Field({
  label,
  required,
  error,
  className = "",
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      <label className="block text-sm font-bold text-slate-800">
        {label} {required && <span className="text-rose-500">*</span>}
      </label>
      {children}
      {error && <p className="mt-1 text-xs font-bold text-rose-600">{error}</p>}
    </div>
  );
}

// Prathyek step chya varcha heading
function StepHeading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="border-b border-slate-100 pb-3">
      <h3 className="text-lg font-bold text-slate-900">{title}</h3>
      <p className="text-sm text-slate-500">{subtitle}</p>
    </div>
  );
}

// View dialog madhla ek "label + value" box
function InfoItem({
  label,
  icon,
  className = "",
  children,
}: {
  label: string;
  icon: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`space-y-1 ${className}`}>
      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
        {label}
      </p>
      <div className="flex items-center gap-1.5 font-medium text-slate-800 break-all">
        {icon}
        {children}
      </div>
    </div>
  );
}

/* eslint-disable @typescript-eslint/no-explicit-any */
// API kontihi shape deu shakto:
// [..], { data: [..] }, { tenants: [..] }, { data: { tenants: [..] } }
function toTenantList(res: unknown): Tenant[] {
  const r = res as any;
  const rows: any[] = Array.isArray(r)
    ? r
    : Array.isArray(r?.data)
      ? r.data
      : Array.isArray(r?.tenants)
        ? r.tenants
        : Array.isArray(r?.data?.tenants)
          ? r.data.tenants
          : [];

  return rows.map((row) => ({
    _id: String(row._id ?? row.id ?? ""),
    name: row.name ?? "",
    email: row.email ?? "",
    phone: row.phone ?? "",
    emergencyContact: row.emergencyContact ?? "",
    propertyName: row.propertyName ?? row.property?.name ?? "",
    unit: row.unit ?? "",
    wing: row.wing ?? "",
    monthlyRent: Number(row.monthlyRent ?? row.rent ?? 0),
    securityDeposit: Number(row.securityDeposit ?? 0),
    moveInDate: row.moveInDate ?? row.leaseStartDate ?? "",
    leaseEndDate: row.leaseEndDate ?? "",
    aadhaarNumber: row.aadhaarNumber ?? "",
    policeVerification: row.policeVerification ?? "Pending",
    status:
      String(row.status ?? "active").toLowerCase() === "inactive"
        ? "inactive"
        : "active",
    notes: row.notes ?? "",
  }));
}
/* eslint-enable @typescript-eslint/no-explicit-any */

// =============================================================================
// 5. MAIN PAGE
// =============================================================================

export default function TenantsPage() {
  // ---------------------------------------------------------------------------
  // 5A. STATES
  // ---------------------------------------------------------------------------

  // Data
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [properties, setProperties] = useState<PropertyOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Search + filter
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  // Pagination + View dialog
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [viewingTenant, setViewingTenant] = useState<Tenant | null>(null);

  // 4-step form
  const [showStepForm, setShowStepForm] = useState(false);
  const [currentStep, setCurrentStep] = useState(1);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState<TenantForm>(INITIAL_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  // Step 2 madhe nivadlelya property che units (A-101 ...)
  const [unitsForProperty, setUnitsForProperty] = useState<{
    propertyId: string;
    options: UnitOption[];
  } | null>(null);

  // ---------------------------------------------------------------------------
  // 5B. LOAD DATA (properties + tenants)
  // ---------------------------------------------------------------------------

  const loadData = useCallback(async () => {
    // 1) Properties aana (/properties)
    try {
      const response = await api.get<Property[] | { data: Property[] }>(
        "/properties",
      );
      const list = Array.isArray(response) ? response : (response?.data ?? []);

      const mapped: PropertyOption[] = list.map(cleanProperty).map((p) => {
        const totalUnits = p.units || 1;
        const occupied = p.occupied || 0;
        const vacant = Math.max(0, totalUnits - occupied);
        return {
          id: String(p._id || p.id || p.name),
          name: p.name,
          location: p.location || "",
          totalUnits,
          occupied,
          vacant,
          suggestedRent: p.rent || 0,
          isAvailable: vacant > 0,
        };
      });
      setProperties(mapped);
    } catch {
      // Server band asel tar properties tashich rahu dya
    }

    // 2) Tenants aana (/tenants)
    try {
      const response = await api.get<unknown>("/tenants");
      console.log("GET /tenants response:", response);
      const list = toTenantList(response);

      // Database madhe jasa aahe tasach dakhva (rikama asel tar rikama)
      setTenants(list);
      saveToLocal(list);
    } catch (error) {
      console.error("GET /tenants failed:", error);
      // Fakta server band asel tevhach local cache vapra
      setTenants(readFromLocal());
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    // Data updates occur after the asynchronous API requests settle.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData();
  }, [loadData]);

  const handleRefresh = () => {
    if (!refreshing) {
      setRefreshing(true);
      void loadData();
    }
  };

  // ---------------------------------------------------------------------------
  // 5C. PROFILE COMPLETE AAHE KA? ("Verified" option lock/unlock karnyasathi)
  // Notes sodun sarve fields bharleli pahijet.
  // ---------------------------------------------------------------------------

  const missingFields = useMemo(() => {
    const missing: string[] = [];
    const f = formData;
    if (f.name.trim().length < 3) missing.push("Full name");
    if (!/^[6-9][0-9]{9}$/.test(cleanPhone(f.phone)))
      missing.push("Valid mobile number");
    if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) missing.push("Email address");
    if (!f.emergencyContact.trim()) missing.push("Emergency contact");
    if (!f.propertyName) missing.push("Property");
    if (!f.unit.trim()) missing.push("Flat / Unit number");
    if (!(Number(f.monthlyRent) > 0)) missing.push("Monthly rent");
    if (!f.securityDeposit.trim() || Number(f.securityDeposit) < 0)
      missing.push("Security deposit");
    if (!f.moveInDate) missing.push("Move-in date");
    if (!f.leaseEndDate || new Date(f.leaseEndDate) <= new Date(f.moveInDate)) {
      missing.push("Valid lease expiry date");
    }
    if (getAadhaarError(f.aadhaarNumber)) missing.push("Valid Aadhaar number");
    return missing;
  }, [formData]);

  const isProfileComplete = missingFields.length === 0;

  // ---------------------------------------------------------------------------
  // 5D. UNITS (vacant unit dropdown)
  // ---------------------------------------------------------------------------

  const findPropertyId = (name: string) =>
    properties.find((p) => p.name === name)?.id ?? "";
  const selectedPropertyId = findPropertyId(formData.propertyName);
  const unitOptions =
    unitsForProperty?.propertyId === selectedPropertyId
      ? unitsForProperty.options
      : [];
  const unitsLoading =
    showStepForm &&
    isRealId(selectedPropertyId) &&
    unitsForProperty?.propertyId !== selectedPropertyId;

  // Form ughadla aani property badalli ki tya property che units aana
  useEffect(() => {
    if (!showStepForm || !isRealId(selectedPropertyId)) {
      return;
    }

    let cancelled = false;

    api
      .get<unknown[] | { data: unknown[] }>(
        `/properties/${selectedPropertyId}/units`,
      )
      .then((response) => {
        const rows = Array.isArray(response)
          ? response
          : (response?.data ?? []);
        const list = rows.map((row): UnitOption => {
          const r = (row ?? {}) as Record<string, unknown>;
          return {
            unitNumber: String(r.unitNumber ?? ""),
            wing: String(r.wing ?? ""),
            type: String(r.type ?? ""),
            status: String(r.status ?? "vacant").toLowerCase(),
          };
        });
        if (!cancelled) {
          setUnitsForProperty({
            propertyId: selectedPropertyId,
            options: list,
          });
        }
      })
      .catch(() => {
        // Server band asel tar user flat number type karel
        if (!cancelled) {
          setUnitsForProperty({ propertyId: selectedPropertyId, options: [] });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [showStepForm, selectedPropertyId]);

  const editingTenant = tenants.find((t) => t._id === editingId) ?? null;
  const hasRealUnits = unitOptions.length > 0;

  // Dropdown madhe: vacant units + edit karatana tenant cha swatacha unit
  const selectableUnits = unitOptions.filter(
    (u) =>
      u.status === "vacant" ||
      (editingTenant !== null &&
        editingTenant.propertyName === formData.propertyName &&
        editingTenant.unit === u.unitNumber),
  );

  // Konata tenant konatya unit madhe rahto te backend la sangto.
  // Error asel tar message deto, sagle theek asel tar "" deto.
  const applyUnitChange = async (
    old: Tenant | null,
    next: { propertyName: string; unit: string; status: "active" | "inactive" },
    tenantId: string,
  ): Promise<string> => {
    const newPropertyId = findPropertyId(next.propertyName);
    const oldPropertyId = old ? findPropertyId(old.propertyName) : "";

    const wantAssigned =
      next.status === "active" &&
      isRealId(newPropertyId) &&
      newPropertyId === selectedPropertyId &&
      unitOptions.some((u) => u.unitNumber === next.unit);
    const oldAssigned =
      old !== null && old.status === "active" && isRealId(oldPropertyId);
    const sameUnit =
      oldAssigned && oldPropertyId === newPropertyId && old?.unit === next.unit;

    // 1) Aadhi navin unit ghya (dusryane ghetla asel tar ithe error yeil)
    if (wantAssigned) {
      try {
        await api.post(
          `/properties/${newPropertyId}/units/${encodeURIComponent(next.unit)}/assign`,
          { tenantId },
        );
      } catch (error) {
        return error instanceof Error
          ? error.message
          : "Could not assign this unit. Please choose another.";
      }
    }

    // 2) Mag junya unit la mokla kara
    if (old && oldAssigned && !(wantAssigned && sameUnit)) {
      try {
        await api.post(
          `/properties/${oldPropertyId}/units/${encodeURIComponent(old.unit)}/release`,
          { tenantId },
        );
      } catch {
        // already mokla aahe kiva server band aahe — kahi karayche nahi
      }
    }
    return "";
  };

  // Property che occupied / vacant count local screen var badalto (+1 kiva -1)
  const changeOccupied = (propertyName: string, delta: number) => {
    setProperties((prev) =>
      prev.map((prop) => {
        if (prop.name !== propertyName) return prop;
        const occupied = Math.max(
          0,
          Math.min(prop.totalUnits, prop.occupied + delta),
        );
        const vacant = prop.totalUnits - occupied;
        return { ...prop, occupied, vacant, isAvailable: vacant > 0 };
      }),
    );
  };

  // ---------------------------------------------------------------------------
  // 5E. FORM OPEN / FIELD UPDATE
  // ---------------------------------------------------------------------------

  // Ek field badalto + tya field cha error kadhto
  const setField = <K extends keyof TenantForm>(
    field: K,
    value: TenantForm[K],
  ) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: "" }));
  };

  const openForm = (tenant: Tenant | null) => {
    if (tenant) {
      // Edit mode: tenant cha data form madhe bhara
      setEditingId(tenant._id);
      setFormData({
        name: tenant.name,
        email: tenant.email,
        phone: tenant.phone,
        emergencyContact: tenant.emergencyContact || "",
        propertyName: tenant.propertyName || properties[0]?.name || "",
        unit: tenant.unit || "",
        wing: tenant.wing || "",
        monthlyRent: String(tenant.monthlyRent || ""),
        securityDeposit: String(tenant.securityDeposit || ""),
        moveInDate: tenant.moveInDate || "",
        leaseEndDate: tenant.leaseEndDate || "",
        aadhaarNumber: tenant.aadhaarNumber || "",
        policeVerification: tenant.policeVerification || "Pending",
        status: tenant.status || "active",
        notes: tenant.notes || "",
      });
    } else {
      // Create mode: pahili available property aapoaap nivda
      const firstAvailable =
        properties.find((p) => p.isAvailable)?.name ||
        properties[0]?.name ||
        "";
      setEditingId(null);
      setFormData({ ...INITIAL_FORM, propertyName: firstAvailable });
    }
    setErrors({});
    setFormError("");
    setCurrentStep(1);
    setShowStepForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // ---------------------------------------------------------------------------
  // 5F. STEP VALIDATION
  // ---------------------------------------------------------------------------

  const validateStep = (step: number): boolean => {
    const newErrors: Record<string, string> = {};
    setFormError("");

    if (step === 1) {
      // Name
      if (!formData.name.trim()) {
        newErrors.name = "Full name is required.";
      } else if (formData.name.trim().length < 3) {
        newErrors.name = "Name must be at least 3 characters.";
      } else if (!/^[A-Za-z][A-Za-z .'-]*$/.test(formData.name.trim())) {
        newErrors.name = "Name can contain only letters, spaces and . ' -";
      }

      // Phone
      if (!formData.phone.trim()) {
        newErrors.phone = "Phone number is required.";
      } else if (!/^[6-9][0-9]{9}$/.test(cleanPhone(formData.phone))) {
        newErrors.phone =
          "Enter a valid 10-digit mobile number (starts with 6-9).";
      }

      // Email (optional, pan dilela asel tar barobar pahije)
      if (
        formData.email.trim() &&
        !/^\S+@\S+\.\S+$/.test(formData.email.trim())
      ) {
        newErrors.email = "Enter a valid email address (e.g. name@domain.com).";
      }
    }

    if (step === 2) {
      // Property
      if (!formData.propertyName) {
        newErrors.propertyName = "Please select an available property.";
      } else {
        const selected = properties.find(
          (p) => p.name === formData.propertyName,
        );
        if (selected && !selected.isAvailable && !editingId) {
          newErrors.propertyName =
            "This property is 100% occupied. Please select an available property.";
        }
      }

      // Unit
      if (!formData.unit.trim()) {
        newErrors.unit = hasRealUnits
          ? "Please select a vacant unit."
          : "Flat / Unit number is required (e.g. Flat 302).";
      } else if (
        hasRealUnits &&
        !selectableUnits.some((u) => u.unitNumber === formData.unit)
      ) {
        newErrors.unit = "Please select a vacant unit from the list.";
      }
    }

    if (step === 3) {
      // Rent
      const rent = Number(formData.monthlyRent);
      if (!formData.monthlyRent || isNaN(rent) || rent <= 0) {
        newErrors.monthlyRent =
          "Enter a valid monthly rent amount (greater than ₹0).";
      }

      // Deposit
      if (
        formData.securityDeposit &&
        (isNaN(Number(formData.securityDeposit)) ||
          Number(formData.securityDeposit) < 0)
      ) {
        newErrors.securityDeposit = "Security deposit cannot be negative.";
      }

      // Dates
      if (formData.leaseEndDate && !formData.moveInDate) {
        newErrors.leaseEndDate = "Select the move-in date first.";
      } else if (formData.moveInDate && formData.leaseEndDate) {
        if (new Date(formData.leaseEndDate) <= new Date(formData.moveInDate)) {
          newErrors.leaseEndDate =
            "Lease end date must be after the move-in date.";
        }
      }
    }

    if (step === 4) {
      // Aadhaar optional aahe, pan dilela asel tar kharach 12 digit Aadhaar pahije
      if (formData.aadhaarNumber.trim()) {
        const aadhaarError = getAadhaarError(formData.aadhaarNumber);
        if (aadhaarError) newErrors.aadhaarNumber = aadhaarError;
      }
      if (formData.policeVerification === "Verified" && !isProfileComplete) {
        newErrors.policeVerification =
          "Complete all tenant information before marking as Verified.";
      }
    }

    setErrors(newErrors);

    if (Object.keys(newErrors).length > 0) {
      setFormError("Please fix the highlighted errors before proceeding.");
      return false;
    }
    return true;
  };

  const handleNextStep = () => {
    if (validateStep(currentStep))
      setCurrentStep((prev) => Math.min(prev + 1, 4));
  };

  const handlePrevStep = () => {
    setErrors({});
    setFormError("");
    setCurrentStep((prev) => Math.max(prev - 1, 1));
  };

  // Stepper box var click: maage jaayla free, pudhe jaayla validation
  const handleStepClick = (stepNum: number) => {
    if (stepNum < currentStep) setCurrentStep(stepNum);
    else if (stepNum > currentStep) handleNextStep();
  };

  // ---------------------------------------------------------------------------
  // 5G. SAVE TENANT (create / update)
  // ---------------------------------------------------------------------------

  // Tenant update karto. Error asel tar message deto, nahi tar "".
  const updateTenant = async (
    id: string,
    payload: TenantPayload,
  ): Promise<string> => {
    const oldTenant = tenants.find((t) => t._id === id) ?? null;

    // Aadhi tenant la nivadlela unit dya. Dusryane ghetla asel tar ithech thambava.
    const unitError = await applyUnitChange(oldTenant, payload, id);
    if (unitError) return unitError;

    let saved: Partial<Tenant> = {};
    try {
      const res = await api.put<Tenant | { data?: Tenant }>(`/tenants/${id}`, payload);
      saved = (res && typeof res === "object" && "data" in res && res.data ? res.data : res) as Partial<Tenant>;
    } catch (error) {
      console.error("PUT /tenants failed:", error);
      return error instanceof Error
        ? error.message
        : "Could not save changes to the server.";
    }

    const updatedList = tenants.map((t) =>
      t._id === id ? { ...t, ...payload, ...saved } : t,
    );
    setTenants(updatedList);
    saveToLocal(updatedList);

    // Property badalli asel tar junya property madhun -1, navin madhe +1
    if (oldTenant && oldTenant.propertyName !== payload.propertyName) {
      changeOccupied(oldTenant.propertyName, -1);
      changeOccupied(payload.propertyName, +1);
    }
    return "";
  };

  // Navin tenant banavto. Error asel tar message deto, nahi tar "".
  const createTenant = async (payload: TenantPayload): Promise<string> => {
    let newId = `t-${Date.now()}`; // server band asel tar temporary id

    try {
      const response = await api.post<Tenant | { data: Tenant }>(
        "/tenants",
        payload,
      );
      console.log("POST /tenants response:", response);
      const created = (
        response && "data" in response && response.data
          ? response.data
          : response
      ) as (Tenant & { id?: string }) | null;
      const createdId = created?._id || created?.id;

      if (createdId) {
        newId = createdId;

        // Navin tenant la unit dya. Fail zale tar tenant parat delete kara.
        const unitError = await applyUnitChange(null, payload, newId);
        if (unitError) {
          try {
            await api.delete(`/tenants/${newId}`);
          } catch {
            // ignore
          }
          return unitError;
        }
      }
    } catch (error) {
      // Save fail zale tar user la dakhva. Fakta local madhe save karu nako,
      // karan reload var te gayab hote.
      console.error("POST /tenants failed:", error);
      return error instanceof Error
        ? error.message
        : "Could not save this tenant to the server.";
    }

    const updatedList = [{ _id: newId, ...payload }, ...tenants];
    setTenants(updatedList);
    saveToLocal(updatedList);
    changeOccupied(payload.propertyName, +1);
    void loadData(); // server var jase aahe tase parat ghya
    return "";
  };

  const handleSubmitForm = async (e: React.SyntheticEvent) => {
    e.preventDefault();

    // Sarve 4 steps tapasa
    const allValid = [1, 2, 3, 4].every((step) => validateStep(step));
    if (!allValid) return;

    setSaving(true);
    setFormError("");

    const payload: TenantPayload = {
      name: formData.name.trim(),
      email: formData.email.trim(),
      phone: formData.phone.trim(),
      emergencyContact: formData.emergencyContact.trim(),
      propertyName: formData.propertyName,
      unit: formData.unit.trim(),
      wing: formData.wing.trim(),
      monthlyRent: Number(formData.monthlyRent) || 0,
      securityDeposit: Number(formData.securityDeposit) || 0,
      moveInDate: formData.moveInDate || new Date().toISOString().split("T")[0],
      leaseEndDate: formData.leaseEndDate || "",
      aadhaarNumber: formatAadhaar(formData.aadhaarNumber),
      policeVerification: formData.policeVerification,
      status: formData.status,
      notes: formData.notes.trim(),
    };

    try {
      const errorMessage = editingId
        ? await updateTenant(editingId, payload)
        : await createTenant(payload);

      if (errorMessage) {
        setFormError(errorMessage); // form open thev, user dusra unit nivdel
        return;
      }
      setShowStepForm(false);
    } finally {
      setSaving(false);
    }
  };

  // ---------------------------------------------------------------------------
  // 5H. DELETE TENANT
  // ---------------------------------------------------------------------------

  const handleDeleteTenant = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to remove tenant "${name}"?`)) return;

    try {
      await api.delete(`/tenants/${id}`);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Could not delete this tenant.";
      window.alert(message);
      return;
    }

    const updatedList = tenants.filter((t) => t._id !== id);
    setTenants(updatedList);
    saveToLocal(updatedList);
    void loadData();
  };

  // ---------------------------------------------------------------------------
  // 5I. SEARCH + FILTER + PAGINATION
  // ---------------------------------------------------------------------------

  const filteredTenants = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tenants.filter((t) => {
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.propertyName.toLowerCase().includes(q) ||
        t.unit.toLowerCase().includes(q) ||
        t.phone.includes(q) ||
        t.email.toLowerCase().includes(q)
      );
    });
  }, [tenants, search, statusFilter]);

  const totalPages = Math.ceil(filteredTenants.length / itemsPerPage);
  const safePage = totalPages > 0 ? Math.min(currentPage, totalPages) : 1;
  const startIndex = (safePage - 1) * itemsPerPage;
  const paginatedTenants = filteredTenants.slice(
    startIndex,
    startIndex + itemsPerPage,
  );

  const activeCount = tenants.filter((t) => t.status === "active").length;

  // ---------------------------------------------------------------------------
  // 5J. LOADING SCREEN
  // ---------------------------------------------------------------------------

  if (loading) {
    return (
      <div className="flex min-h-[400px] flex-col items-center justify-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
        <p className="text-sm font-bold text-slate-600">Loading tenants...</p>
      </div>
    );
  }

  // ===========================================================================
  // 6. UI
  // ===========================================================================

  return (
    <div className="mx-auto w-full max-w-7xl space-y-8 px-4 py-6 font-sans sm:px-6 lg:px-8">
      {/* ------------------------------ HEADER ------------------------------ */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-slate-900 sm:text-4xl">
            Tenants
          </h1>
          <p className="mt-1.5 text-base font-semibold text-slate-500">
            {tenants.length} Total Registered Tenants ·{" "}
            <span className="font-bold text-emerald-600">
              {activeCount} Active Leases
            </span>
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={handleRefresh}
            disabled={refreshing}
            className="h-11 gap-2 border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
            {refreshing ? "Refreshing..." : "Refresh"}
          </Button>

          {!showStepForm && (
            <Button
              onClick={() => openForm(null)}
              className="h-11 gap-2 bg-indigo-600 px-5 text-sm font-bold text-white shadow-md hover:bg-indigo-700"
            >
              <Plus className="h-5 w-5" /> Add New Tenant
            </Button>
          )}
        </div>
      </div>

      {/* ------------------------- 4-STEP FORM (page madhe) ------------------------- */}
      {showStepForm && (
        <div className="rounded-3xl border-2 border-indigo-500/30 bg-white p-6 shadow-xl transition-all sm:p-10">
          {/* Form header */}
          <div className="flex items-center justify-between border-b border-slate-100 pb-6">
            <div>
              <span className="inline-block rounded-lg bg-indigo-50 px-3 py-1 text-xs font-black uppercase tracking-wider text-indigo-700">
                {editingId
                  ? "Update Tenant Information"
                  : "New Tenant Registration"}
              </span>
              <h2 className="mt-2 text-2xl font-black text-slate-900 sm:text-3xl">
                {editingId ? `Edit Profile: ${formData.name}` : "Add Tenant"}
              </h2>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowStepForm(false)}
              className="gap-1.5 text-sm font-semibold text-slate-500 hover:text-slate-800"
            >
              <X className="h-4 w-4" /> Cancel & Close
            </Button>
          </div>

          {/* Stepper (1 2 3 4) */}
          <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {STEPS.map((step) => {
              const isCurrent = currentStep === step.num;
              const isDone = currentStep > step.num;
              return (
                <div
                  key={step.num}
                  onClick={() => handleStepClick(step.num)}
                  className={`cursor-pointer rounded-2xl border-2 p-4 transition-all ${isCurrent
                    ? "border-indigo-600 bg-indigo-50/70 shadow-sm ring-2 ring-indigo-600/20"
                    : isDone
                      ? "border-emerald-300 bg-emerald-50/40"
                      : "border-slate-200 bg-slate-50/60 opacity-60"
                    }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`flex h-8 w-8 items-center justify-center rounded-xl text-sm font-black ${isCurrent
                        ? "bg-indigo-600 text-white shadow-sm"
                        : isDone
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-200 text-slate-700"
                        }`}
                    >
                      {isDone ? "✓" : step.num}
                    </span>
                    <p className="truncate text-sm font-extrabold text-slate-900">
                      {step.title}
                    </p>
                  </div>
                  <p className="mt-2 text-xs font-medium text-slate-500">
                    {step.desc}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Common error box */}
          {formError && (
            <div className="mt-6 flex items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-bold text-rose-700">
              <AlertCircle className="h-5 w-5 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* ---------------- STEP 1: Personal Info ---------------- */}
          {currentStep === 1 && (
            <div className="mt-8 space-y-6">
              <StepHeading
                title="Step 1: Tenant Contact & Personal Information"
                subtitle="Enter the tenant's primary contact and emergency details."
              />

              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                <Field label="Full Name" required error={errors.name}>
                  <input
                    type="text"
                    placeholder="e.g. Rahul Patil"
                    value={formData.name}
                    onChange={(e) => setField("name", e.target.value)}
                    className={inputClass(!!errors.name)}
                  />
                </Field>

                <Field
                  label="Phone / Mobile Number"
                  required
                  error={errors.phone}
                >
                  <input
                    type="text"
                    placeholder="e.g. 9876543210"
                    value={formData.phone}
                    onChange={(e) => setField("phone", e.target.value)}
                    className={inputClass(!!errors.phone)}
                  />
                </Field>

                <Field label="Email Address (Optional)" error={errors.email}>
                  <input
                    type="email"
                    placeholder="e.g. name@gmail.com"
                    value={formData.email}
                    onChange={(e) => setField("email", e.target.value)}
                    className={inputClass(!!errors.email)}
                  />
                </Field>

                <Field label="Emergency Contact Person & Phone">
                  <input
                    type="text"
                    placeholder="e.g. Name (Relation): +91 XXXXX XXXXX"
                    value={formData.emergencyContact}
                    onChange={(e) =>
                      setField("emergencyContact", e.target.value)
                    }
                    className={inputClass(false)}
                  />
                </Field>
              </div>
            </div>
          )}

          {/* ---------------- STEP 2: Property + Unit ---------------- */}
          {currentStep === 2 && (
            <div className="mt-8 space-y-6">
              <StepHeading
                title="Step 2: Select an Available Property & Flat"
                subtitle="Only properties with vacant units are eligible for new tenant allotment."
              />

              {/* Property cards */}
              <div>
                <label className="mb-2 block text-sm font-bold text-slate-800">
                  Choose Available Building / Project{" "}
                  <span className="text-rose-500">*</span>
                </label>
                {errors.propertyName && (
                  <p className="mb-3 text-xs font-bold text-rose-600">
                    {errors.propertyName}
                  </p>
                )}

                {properties.length === 0 && (
                  <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-semibold text-amber-700">
                    No properties found. Please add a property from the
                    Properties page first.
                  </p>
                )}

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                  {properties.map((prop) => {
                    const isSelected = formData.propertyName === prop.name;
                    const canSelect = prop.isAvailable || !!editingId;

                    return (
                      <div
                        key={prop.id}
                        onClick={() => {
                          if (!canSelect) return;
                          const changed = prop.name !== formData.propertyName;
                          setFormData((prev) => ({
                            ...prev,
                            propertyName: prop.name,
                            monthlyRent: String(
                              prop.suggestedRent || prev.monthlyRent,
                            ),
                            // property badalli tar unit list pan badalte, mhanun unit reset
                            unit: changed ? "" : prev.unit,
                            wing: changed ? "" : prev.wing,
                          }));
                          if (errors.propertyName)
                            setErrors((prev) => ({
                              ...prev,
                              propertyName: "",
                            }));
                        }}
                        className={`relative flex flex-col justify-between rounded-2xl border-2 p-4 transition-all ${!canSelect
                          ? "cursor-not-allowed border-slate-200 bg-slate-100/70 opacity-60"
                          : isSelected
                            ? "cursor-pointer border-indigo-600 bg-indigo-50/60 shadow-md ring-2 ring-indigo-600/20"
                            : "cursor-pointer border-slate-200 bg-white hover:border-slate-300 hover:shadow-xs"
                          }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-base font-extrabold text-slate-900">
                              {prop.name}
                            </p>
                            {prop.location && (
                              <p className="mt-0.5 flex items-center gap-1 truncate text-xs font-medium text-slate-500">
                                <MapPin className="h-3 w-3" /> {prop.location}
                              </p>
                            )}
                          </div>

                          {/* Checkbox */}
                          <div
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 transition ${isSelected
                              ? "border-indigo-600 bg-indigo-600 text-white"
                              : !prop.isAvailable
                                ? "border-slate-300 bg-slate-200"
                                : "border-slate-300 bg-white"
                              }`}
                          >
                            {isSelected && (
                              <Check className="h-4 w-4 stroke-[3]" />
                            )}
                          </div>
                        </div>

                        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                          <span
                            className={`inline-block rounded-md px-2 py-0.5 text-xs font-bold ${prop.isAvailable
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-rose-50 text-rose-700"
                              }`}
                          >
                            {prop.isAvailable
                              ? `${prop.vacant} Units Available`
                              : "Fully Occupied (No Vacancy)"}
                          </span>

                          {prop.suggestedRent > 0 && (
                            <span className="text-xs font-bold text-slate-700">
                              ₹{prop.suggestedRent.toLocaleString("en-IN")}/mo
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Flat + Wing */}
              <div className="grid grid-cols-1 gap-6 pt-2 sm:grid-cols-2">
                <Field label="Flat / Unit Number" required error={errors.unit}>
                  {unitsLoading ? (
                    <div className="mt-2 flex h-12 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm font-semibold text-slate-500">
                      <Loader2 className="h-4 w-4 animate-spin" /> Loading
                      units...
                    </div>
                  ) : hasRealUnits ? (
                    // Backend madhe units astil tar dropdown
                    <select
                      value={formData.unit}
                      onChange={(e) => {
                        const picked = unitOptions.find(
                          (u) => u.unitNumber === e.target.value,
                        );
                        setFormData((prev) => ({
                          ...prev,
                          unit: e.target.value,
                          wing: picked ? picked.wing : "",
                        }));
                        if (errors.unit)
                          setErrors((prev) => ({ ...prev, unit: "" }));
                      }}
                      className={inputClass(!!errors.unit)}
                    >
                      <option value="">Select a vacant unit</option>
                      {selectableUnits.map((u) => (
                        <option key={u.unitNumber} value={u.unitNumber}>
                          {u.unitNumber}
                          {u.type ? ` · ${u.type}` : ""}
                        </option>
                      ))}
                    </select>
                  ) : (
                    // Units nasatil tar user swatah type karto
                    <input
                      type="text"
                      placeholder="e.g. Flat 302"
                      value={formData.unit}
                      onChange={(e) => setField("unit", e.target.value)}
                      className={inputClass(!!errors.unit)}
                    />
                  )}

                  {!unitsLoading &&
                    hasRealUnits &&
                    selectableUnits.length === 0 && (
                      <p className="mt-1 text-xs font-bold text-amber-600">
                        No vacant units in this property. Add units from the
                        Properties page first.
                      </p>
                    )}
                  {!unitsLoading &&
                    hasRealUnits &&
                    selectableUnits.length > 0 && (
                      <p className="mt-1 text-xs font-medium text-slate-500">
                        {selectableUnits.length} vacant of {unitOptions.length}{" "}
                        units
                      </p>
                    )}
                  {!unitsLoading && !hasRealUnits && (
                    <p className="mt-1 text-xs font-medium text-slate-500">
                      No units set up for this property yet. Type the flat
                      number, or add units from the Properties page.
                    </p>
                  )}
                </Field>

                <Field
                  label={`Wing / Tower / Block ${hasRealUnits ? "(Automatic)" : "(Optional)"}`}
                >
                  <input
                    type="text"
                    placeholder={
                      hasRealUnits
                        ? "Filled when you select a unit"
                        : "e.g. Wing A"
                    }
                    value={formData.wing}
                    disabled={hasRealUnits}
                    onChange={(e) => setField("wing", e.target.value)}
                    className={`${inputClass(false)} disabled:bg-slate-100 disabled:text-slate-500`}
                  />
                </Field>
              </div>
            </div>
          )}

          {/* ---------------- STEP 3: Rent & Dates ---------------- */}
          {currentStep === 3 && (
            <div className="mt-8 space-y-6">
              <StepHeading
                title="Step 3: Agreed Rent & Agreement Duration"
                subtitle="Specify the monthly rental amount, security deposit, and tenancy dates."
              />

              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                <Field
                  label="Monthly Rent (₹)"
                  required
                  error={errors.monthlyRent}
                >
                  <input
                    type="number"
                    placeholder="e.g. 35000"
                    value={formData.monthlyRent}
                    onChange={(e) => setField("monthlyRent", e.target.value)}
                    className={inputClass(!!errors.monthlyRent)}
                  />
                </Field>

                <Field
                  label="Security Deposit Amount (₹)"
                  error={errors.securityDeposit}
                >
                  <input
                    type="number"
                    placeholder="e.g. 100000"
                    value={formData.securityDeposit}
                    onChange={(e) =>
                      setField("securityDeposit", e.target.value)
                    }
                    className={inputClass(!!errors.securityDeposit)}
                  />
                </Field>

                <Field label="Move-in Date">
                  <input
                    type="date"
                    value={formData.moveInDate}
                    onChange={(e) => {
                      setField("moveInDate", e.target.value);
                      if (errors.leaseEndDate)
                        setErrors((prev) => ({ ...prev, leaseEndDate: "" }));
                    }}
                    className={inputClass(false)}
                  />
                </Field>

                <Field label="Lease Expiry Date" error={errors.leaseEndDate}>
                  <input
                    type="date"
                    value={formData.leaseEndDate}
                    onChange={(e) => setField("leaseEndDate", e.target.value)}
                    className={inputClass(!!errors.leaseEndDate)}
                  />
                </Field>
              </div>
            </div>
          )}

          {/* ---------------- STEP 4: KYC & Notes ---------------- */}
          {currentStep === 4 && (
            <div className="mt-8 space-y-6">
              <StepHeading
                title="Step 4: Identity Verification & Profile Status"
                subtitle="Record Aadhaar verification and active lease status."
              />

              <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
                <Field
                  label="Aadhaar Number (12 digits)"
                  error={errors.aadhaarNumber}
                >
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={14}
                    placeholder="e.g. 2345 6789 0124"
                    value={formData.aadhaarNumber}
                    onChange={(e) =>
                      setField("aadhaarNumber", formatAadhaar(e.target.value))
                    }
                    className={inputClass(!!errors.aadhaarNumber)}
                  />
                </Field>

                <Field
                  label="Police Verification"
                  error={errors.policeVerification}
                >
                  <select
                    value={
                      !isProfileComplete &&
                        formData.policeVerification === "Verified"
                        ? "Pending"
                        : formData.policeVerification
                    }
                    onChange={(e) =>
                      setField("policeVerification", e.target.value)
                    }
                    className={inputClass(false)}
                  >
                    <option value="Verified" disabled={!isProfileComplete}>
                      {isProfileComplete
                        ? "Verified"
                        : "Verified (locked - complete all info)"}
                    </option>
                    <option value="Pending">Pending</option>
                    <option value="In Progress">In Progress</option>
                  </select>

                  {isProfileComplete ? (
                    <p className="mt-1 text-xs font-bold text-emerald-600">
                      All information is complete. You can mark this tenant as
                      Verified.
                    </p>
                  ) : (
                    <p className="mt-1 text-xs font-semibold text-amber-600">
                      Fill these to unlock &quot;Verified&quot;:{" "}
                      {missingFields.join(", ")}.
                    </p>
                  )}
                </Field>

                <Field label="Tenancy Status">
                  <select
                    value={formData.status}
                    onChange={(e) =>
                      setField(
                        "status",
                        e.target.value as "active" | "inactive",
                      )
                    }
                    className={inputClass(false)}
                  >
                    <option value="active">Active (Currently Living)</option>
                    <option value="inactive">Inactive (Vacated)</option>
                  </select>
                </Field>

                <Field label="Important Tenant Notes" className="sm:col-span-3">
                  <textarea
                    rows={3}
                    placeholder="e.g. Workplace, vehicle parking slot, or specific terms..."
                    value={formData.notes}
                    onChange={(e) => setField("notes", e.target.value)}
                    className="mt-2 w-full rounded-xl border border-slate-300 p-4 text-base font-medium text-slate-900 outline-none transition focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20"
                  />
                </Field>
              </div>
            </div>
          )}

          {/* Form buttons: Previous / Next / Save */}
          <div className="mt-10 flex items-center justify-between border-t border-slate-100 pt-6">
            <Button
              type="button"
              variant="outline"
              disabled={currentStep === 1}
              onClick={handlePrevStep}
              className="h-12 gap-2 px-6 text-sm font-bold text-slate-700"
            >
              <ChevronLeft className="h-4 w-4" /> Previous Step
            </Button>

            {currentStep < 4 ? (
              <Button
                type="button"
                onClick={handleNextStep}
                className="h-12 gap-2 bg-indigo-600 px-7 text-sm font-bold text-white shadow-md hover:bg-indigo-700"
              >
                Continue to Next Step <ChevronRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button
                type="button"
                onClick={handleSubmitForm}
                disabled={saving}
                className="h-12 gap-2 bg-emerald-600 px-8 text-base font-extrabold text-white shadow-lg hover:bg-emerald-700"
              >
                {saving ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-5 w-5" />
                )}
                {editingId ? "Save Changes" : "Register Tenant Now"}
              </Button>
            )}
          </div>
        </div>
      )}

      {/* ----------------------------- SEARCH + FILTER ----------------------------- */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="absolute left-4 top-3.5 h-5 w-5 text-slate-400" />
          <input
            type="text"
            placeholder="Search by tenant name, building, flat number, or phone..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
            className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-12 pr-4 text-base font-medium text-slate-800 outline-none transition focus:border-indigo-500 focus:bg-white"
          />
        </div>

        <div className="flex items-center gap-3">
          <span className="text-sm font-bold text-slate-500">Status:</span>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="h-12 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 outline-none focus:border-indigo-500"
          >
            <option value="all">All Tenants ({tenants.length})</option>
            <option value="active">Active ({activeCount})</option>
            <option value="inactive">
              Inactive ({tenants.length - activeCount})
            </option>
          </select>
        </div>
      </div>

      {/* ------------------------------ TENANTS TABLE ------------------------------ */}
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-base">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-black uppercase tracking-wider text-slate-500">
                <th className="py-4 pl-6 pr-4">Tenant Profile</th>
                <th className="px-4 py-4">Property & Flat</th>
                <th className="px-4 py-4">Rent / Deposit</th>
                <th className="px-4 py-4">Agreement Term</th>
                <th className="px-4 py-4">Verification</th>
                <th className="px-4 py-4">Status</th>
                <th className="py-4 pl-4 pr-6 text-right">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {filteredTenants.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-16 text-center text-base font-semibold text-slate-400"
                  >
                    {tenants.length === 0
                      ? 'No tenants yet. Click "Add New Tenant" to add one.'
                      : "No tenants found matching your search."}
                  </td>
                </tr>
              ) : (
                paginatedTenants.map((t) => (
                  // Row var click kela ki View dialog ughadto
                  <tr
                    key={t._id}
                    onClick={() => setViewingTenant(t)}
                    className="cursor-pointer transition hover:bg-indigo-50/40"
                  >
                    <td className="py-4 pl-6 pr-4">
                      <p className="text-base font-extrabold text-slate-900">
                        {t.name}
                      </p>
                      <div className="mt-1 flex items-center gap-2 text-sm font-medium text-slate-500">
                        <span>{t.phone}</span>
                      </div>
                    </td>

                    <td className="px-4 py-4">
                      <p className="text-base font-bold text-slate-900">
                        {t.propertyName}
                      </p>
                      <p className="text-sm font-semibold text-indigo-600">
                        {t.unit} {t.wing ? `(${t.wing})` : ""}
                      </p>
                    </td>

                    <td className="px-4 py-4">
                      <p className="text-base font-extrabold text-slate-900">
                        ₹{(t.monthlyRent || 0).toLocaleString("en-IN")}{" "}
                        <span className="text-xs font-semibold text-slate-400">
                          /mo
                        </span>
                      </p>
                      <p className="text-xs font-medium text-slate-400">
                        Deposit: ₹
                        {(t.securityDeposit || 0).toLocaleString("en-IN")}
                      </p>
                    </td>

                    <td className="px-4 py-4 text-sm font-medium text-slate-600">
                      <p>{t.moveInDate || "N/A"}</p>
                      <p className="text-xs text-slate-400">
                        to {t.leaseEndDate || "Ongoing"}
                      </p>
                    </td>

                    <td className="px-4 py-4">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold ${verificationClass(t.policeVerification)}`}
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        {t.policeVerification || "Pending"}
                      </span>
                    </td>

                    <td className="px-4 py-4">
                      <span
                        className={`inline-block rounded-full px-3 py-1 text-xs font-extrabold capitalize ${t.status === "active"
                          ? "bg-emerald-100/70 text-emerald-800"
                          : "bg-slate-100 text-slate-600"
                          }`}
                      >
                        {t.status}
                      </span>
                    </td>

                    <td className="py-4 pl-4 pr-6 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {/* stopPropagation: button dabla tar row cha click (View dialog) hou naye */}
                        <button
                          type="button"
                          title="Edit tenant"
                          onClick={(e) => {
                            e.stopPropagation();
                            openForm(t);
                          }}
                          className="cursor-pointer rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 hover:text-indigo-600"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title="Delete tenant"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteTenant(t._id, t.name);
                          }}
                          className="cursor-pointer rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-rose-50 hover:text-rose-600"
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

        {/* Pagination bar */}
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
              Showing {startIndex + 1} to{" "}
              {Math.min(startIndex + itemsPerPage, filteredTenants.length)} of{" "}
              {filteredTenants.length} tenants
            </p>

            {totalPages > 1 && (
              <Pagination className="mx-0 w-auto">
                <PaginationContent>
                  <PaginationItem>
                    <PaginationPrevious
                      href="#"
                      onClick={(e) => {
                        e.preventDefault();
                        setCurrentPage((prev) => Math.max(prev - 1, 1));
                      }}
                      className={
                        safePage === 1
                          ? "pointer-events-none opacity-50"
                          : "cursor-pointer"
                      }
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
                        setCurrentPage((prev) =>
                          Math.min(prev + 1, totalPages),
                        );
                      }}
                      className={
                        safePage === totalPages
                          ? "pointer-events-none opacity-50"
                          : "cursor-pointer"
                      }
                    />
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
            )}
          </div>
        )}
      </div>

      {/* --------------------------- VIEW TENANT DIALOG --------------------------- */}
      <Dialog
        open={!!viewingTenant}
        onOpenChange={(open) => {
          if (!open) setViewingTenant(null);
        }}
      >
        <DialogContent className="overflow-hidden rounded-2xl border-0 bg-white p-0 shadow-2xl sm:max-w-lg">
          {viewingTenant && (
            <>
              {/* Header: naav + property */}
              <DialogHeader className="border-b border-slate-100 bg-slate-50/80 px-6 py-5">
                <div className="flex items-center gap-3 pr-6">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-lg font-black text-indigo-700">
                    {viewingTenant.name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <DialogTitle className="text-lg font-bold text-slate-900">
                      {viewingTenant.name}
                    </DialogTitle>
                    <DialogDescription className="mt-0.5 text-xs text-slate-500">
                      {viewingTenant.propertyName} · {viewingTenant.unit}
                      {viewingTenant.wing ? ` (${viewingTenant.wing})` : ""}
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              <div className="max-h-[70vh] space-y-4 overflow-y-auto px-6 py-5">
                {/* Rent + status */}
                <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 p-4">
                  <div>
                    <p className="text-xs font-medium text-slate-500">
                      Monthly Rent
                    </p>
                    <p className="mt-0.5 text-2xl font-bold text-slate-900">
                      ₹
                      {(viewingTenant.monthlyRent || 0).toLocaleString("en-IN")}
                    </p>
                    <p className="text-xs text-slate-500">
                      Deposit: ₹
                      {(viewingTenant.securityDeposit || 0).toLocaleString(
                        "en-IN",
                      )}
                    </p>
                  </div>

                  <div className="flex flex-col items-end gap-1.5">
                    <span
                      className={`inline-block rounded-full px-3 py-1 text-xs font-extrabold capitalize ${viewingTenant.status === "active"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-200 text-slate-700"
                        }`}
                    >
                      {viewingTenant.status}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-bold ${verificationClass(viewingTenant.policeVerification)}`}
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {viewingTenant.policeVerification || "Pending"}
                    </span>
                  </div>
                </div>

                {/* Contact + KYC */}
                <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
                  <div className="space-y-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Phone Number
                    </p>
                    <a
                      href={`tel:${viewingTenant.phone}`}
                      className="inline-flex items-center gap-1.5 font-semibold text-indigo-600 hover:underline"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      {viewingTenant.phone}
                    </a>
                  </div>

                  <InfoItem
                    label="Email Address"
                    icon={
                      <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    }
                  >
                    <span>{viewingTenant.email || "Not provided"}</span>
                  </InfoItem>

                  <InfoItem
                    label="Aadhaar Number"
                    icon={<FileCheck className="h-3.5 w-3.5 text-slate-400" />}
                  >
                    <span>{viewingTenant.aadhaarNumber || "Not provided"}</span>
                  </InfoItem>

                  <InfoItem
                    label="Emergency Contact"
                    icon={
                      <User className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    }
                  >
                    <span>
                      {viewingTenant.emergencyContact || "Not provided"}
                    </span>
                  </InfoItem>

                  <InfoItem
                    label="Agreement Duration"
                    icon={<Calendar className="h-3.5 w-3.5 text-slate-400" />}
                    className="sm:col-span-2"
                  >
                    <span>
                      {viewingTenant.moveInDate || "N/A"} →{" "}
                      {viewingTenant.leaseEndDate || "Ongoing"}
                    </span>
                  </InfoItem>
                </div>

                {/* Notes */}
                <div className="space-y-1.5 rounded-xl border border-indigo-100 bg-indigo-50/40 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-700">
                    <FileText className="h-3.5 w-3.5" />
                    <span>Notes</span>
                  </div>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                    {viewingTenant.notes?.trim()
                      ? viewingTenant.notes
                      : "No additional notes for this tenant."}
                  </p>
                </div>
              </div>

              {/* Footer: WhatsApp / Close / Edit */}
              {/* <DialogFooter className="flex flex-row flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/50 px-6 py-4">
                <a
                  href={`https://wa.me/91${cleanPhone(viewingTenant.phone)}?text=${encodeURIComponent(
                    `Hello ${viewingTenant.name}, this is a message regarding ${viewingTenant.propertyName} (${viewingTenant.unit}).`,
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp
                </a>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setViewingTenant(null)}
                    className="h-9 cursor-pointer rounded-xl border-slate-200 px-4 text-xs font-semibold text-slate-600"
                  >
                    Close
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      const target = viewingTenant;
                      setViewingTenant(null);
                      openForm(target);
                    }}
                    className="h-9 cursor-pointer rounded-xl bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-700"
                  >
                    <Pencil className="mr-1.5 h-3.5 w-3.5" />
                    Edit Tenant
                  </Button>
                </div>
              </DialogFooter> */}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
