/* eslint-disable @next/next/no-img-element */
"use client";
// हे Next.js App Router पेज आहे: संबंधित URL वर UI दाखवते आणि API मधून डेटा आणते.

// =============================================================================
// app/(admin)/rent-payments/page.tsx — RENT & PAYMENTS
//
// Ha page kay karto:
//  1. Backend (/rent-payments) kadun real rent payments load karto
//  2. KPI cards dakhavto: Collected, Pending, Overdue, Transactions
//  3. Search + status tabs (All / Paid / Pending / Overdue) + pagination
//  4. "Record Payment" & "Edit Payment" dialog (React Hook Form + zod validation)
//  5. Tenant nivadla ki property, unit aani rent aapoaap bharto
//  6. Row var click kelyavar Receipt Details dialog ughadto
//  7. Pending / Overdue payment ek click var "Mark Paid" karta yete
//
//  ⭐ AUTO OVERDUE:
//     Jar payment "Pending" aahe aani tichi date (due date) aajchya aadhichi
//     aahe, tar page aapoaap tyala "Overdue" dakhavto. Database madhe kahi
//     change karaychi garaj nahi. Admin ata "Mark Paid" dabun Paid karu shakto.
// =============================================================================

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  AlertCircle,
  Banknote,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Landmark,
  Loader2,
  Pencil,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  Smartphone,
  Trash2,
  User,
  Wallet,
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
import { resolveImageUrl } from "@/lib/image-url";

// =============================================================================
// 1. CONSTANTS
// =============================================================================

const PAYMENT_METHODS = ["UPI", "Bank Transfer", "Cheque", "Cash"] as const;
const STATUS_TABS = ["All", "Paid", "Pending", "Overdue"] as const;

// Status badge cha rang (badge + dot)
const STATUS_STYLE = {
  Paid: {
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dot: "bg-emerald-500",
  },
  Pending: {
    badge: "bg-amber-50 text-amber-700 border-amber-200",
    dot: "bg-amber-500",
  },
  Overdue: {
    badge: "bg-rose-50 text-rose-700 border-rose-200",
    dot: "bg-rose-500",
  },
} as const;

// Payment method che icons
const METHOD_ICON: Record<string, ReactNode> = {
  UPI: <Smartphone className="h-3.5 w-3.5" />,
  "Bank Transfer": <Landmark className="h-3.5 w-3.5" />,
  Cheque: <FileText className="h-3.5 w-3.5" />,
  Cash: <Banknote className="h-3.5 w-3.5" />,
};

// =============================================================================
// 2. TYPES
// =============================================================================

type PaymentStatus = "Paid" | "Pending" | "Overdue";
type StatusTab = (typeof STATUS_TABS)[number];

// Backend madhun yenara payment
type Payment = {
  _id?: string;
  id?: string;
  tenantId?: string;
  receiptNo: string;
  tenantName: string;
  propertyName: string;
  unit: string;
  amount: number; // rupees
  paymentMethod: (typeof PAYMENT_METHODS)[number];
  reference?: string; // cheque no / UPI ref (optional)
  date: string; // "YYYY-MM-DD" (Pending asel tar ha due date aahe)
  status: PaymentStatus; // database madhli kharee status
  createdAt?: string;
  receiptImage?: string;
  submittedByTenant?: boolean;
};

// Payment + screen var dakhvaychi status.
// status        = database madhli (Pending)
// displayStatus = screen var dakhvaychi (date geli asel tar Overdue)
type PaymentRow = Payment & { displayStatus: PaymentStatus };

// /tenants API madhun yenara tenant (dropdown + auto-fill sathi)
type TenantOption = {
  _id?: string;
  name: string;
  propertyName?: string;
  unit?: string;
  monthlyRent?: number;
  status?: string;
  moveInDate?: string;
};

type LeaseOption = {
  _id?: string;
  tenantId?: string;
  tenantName?: string;
  rentDueDay?: number;
  startDate?: string;
};

// API kadhi array deto, kadhi { data: [...] } deto — donhi chalte
type ListResponse<T> = T[] | { data?: T[] };

// =============================================================================
// 3. HELPER FUNCTIONS
// =============================================================================

// Aajchi tarikh "YYYY-MM-DD" format madhe
function getTodayString(): string {
  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${month}-${day}`;
}

// "2026-12-02" -> "2 Dec 2026"
function formatDisplayDate(iso: string): string {
  const [y, m, d] = (iso ?? "").slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return iso || "N/A";
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

// 35000 -> "₹35,000"
const formatRupees = (value: number) =>
  `₹${(Number(value) || 0).toLocaleString("en-IN")}`;

// MongoDB cha id "_id" asto, kadhi "id" — donhi sambhalto
function getPaymentId(payment: Payment | null | undefined): string {
  return String(payment?._id ?? payment?.id ?? "");
}

function toList<T>(response: ListResponse<T>): T[] {
  return Array.isArray(response) ? response : (response?.data ?? []);
}

// ⭐ AUTO OVERDUE LOGIC
// Pending + date aajchya aadhichi  =>  Overdue
// Baki sarva status jashi aahe tashi rahtat.
// ("YYYY-MM-DD" strings direct compare karta yetat, mhanun simple aahe)
function getDisplayStatus(payment: Payment, today: string, leaseStartDate?: string): PaymentStatus {
  const dueDate = (payment.date ?? "").slice(0, 10);
  const leaseStart = (leaseStartDate ?? "").slice(0, 10);
  if (leaseStart && dueDate && dueDate < leaseStart && payment.status !== "Paid") return "Pending";
  if (payment.status === "Pending" && today && dueDate && dueDate < today) {
    return "Overdue";
  }
  return payment.status;
}

// Kiti divas zale (Overdue badge khali "5 days late" dakhvayla)
function getDaysLate(date: string, today: string): number {
  const toTime = (iso: string) => {
    const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
    return new Date(y, m - 1, d).getTime();
  };
  const oneDay = 24 * 60 * 60 * 1000;
  return Math.max(0, Math.round((toTime(today) - toTime(date)) / oneDay));
}

// Receipt madhe special characters (<, >, &) safe karto
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Receipt print window ughadto (tithun PDF pan save karta yeto)
function printReceipt(payment: PaymentRow) {
  const win = window.open("", "_blank", "width=700,height=800");
  if (!win) {
    alert("Please allow pop-ups to print the receipt.");
    return;
  }

  const row = (label: string, value: string) =>
    `<tr><td class="l">${label}</td><td class="v">${escapeHtml(value)}</td></tr>`;

  win.document
    .write(`<!DOCTYPE html><html><head><title>Receipt ${escapeHtml(payment.receiptNo)}</title>
    <style>
      body{font-family:Arial,sans-serif;padding:40px;color:#0f172a}
      .head{border-bottom:2px solid #4f46e5;padding-bottom:14px;margin-bottom:24px;display:flex;justify-content:space-between;align-items:center}
      h1{font-size:22px;margin:0}.no{color:#64748b;font-size:13px;margin-top:4px}
      .badge{background:#eef2ff;color:#4338ca;padding:6px 12px;border-radius:6px;font-weight:bold;font-size:13px}
      table{width:100%;border-collapse:collapse}td{padding:12px 8px;border-bottom:1px solid #e2e8f0;font-size:14px}
      .l{color:#64748b;width:40%}.v{font-weight:bold}
      .amount{margin-top:24px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:18px;display:flex;justify-content:space-between;font-size:18px;font-weight:bold}
      .sign{margin-top:70px;text-align:right;font-size:13px}.sign div{display:inline-block;border-top:1px solid #475569;padding-top:6px;width:200px;text-align:center}
    </style></head><body>
    <div class="head"><div><h1>RENT PAYMENT RECEIPT</h1><div class="no">Receipt No: ${escapeHtml(payment.receiptNo)}</div></div>
    <span class="badge">${escapeHtml(payment.displayStatus)}</span></div>
    <table>
      ${row("Tenant", payment.tenantName)}
      ${row("Property", payment.propertyName)}
      ${row("Unit", payment.unit)}
      ${row("Date", formatDisplayDate(payment.date))}
      ${row("Payment Mode", payment.paymentMethod)}
      ${payment.reference ? row("Reference", payment.reference) : ""}
    </table>
    <div class="amount"><span>Amount</span><span>${escapeHtml(formatRupees(payment.amount))}</span></div>
    <div class="sign"><div>Landlord Signature</div></div>
    <script>window.onload=function(){window.print()}</script></body></html>`);
  win.document.close();
}

// Input box cha style (error asel tar laal border)
function inputClass(hasError: boolean): string {
  const base =
    "mt-1.5 h-10 w-full rounded-xl border bg-white px-3 text-sm font-medium outline-none transition-all";
  return hasError
    ? `${base} border-rose-400 bg-rose-50/30 focus:ring-2 focus:ring-rose-100`
    : `${base} border-slate-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100`;
}

// Number input cha value "" asel tar 0 kara
const toNumber = (value: unknown) =>
  value === "" || value == null ? 0 : Number(value);

// =============================================================================
// 4. FORM SCHEMA (zod validation)
// =============================================================================

const paymentSchema = z.object({
  tenantName: z.string().trim().min(2, "Tenant name is required"),
  propertyName: z.string().trim().min(1, "Property is required"),
  unit: z.string().trim().min(1, "Unit is required"),
  amount: z.number().positive("Amount must be greater than 0"),
  paymentMethod: z.enum(PAYMENT_METHODS),
  reference: z.string().trim().optional(),
  date: z.string().min(1, "Date is required"),
  status: z.enum(["Paid", "Pending", "Overdue"]),
});

type PaymentFormValues = z.infer<typeof paymentSchema>;

// Rikama form. Date ethe jaanun rikami theval aahe, karan render dara
// "new Date()" vaparta yet nahi (Next.js error deto).
const BLANK_FORM: PaymentFormValues = {
  tenantName: "",
  propertyName: "",
  unit: "",
  amount: 0,
  paymentMethod: "UPI",
  reference: "",
  date: "",
  status: "Paid",
};

// Navin payment sathi form (date = aaj). Fakt button click var vaparto, render madhe nahi.
function getEmptyForm(): PaymentFormValues {
  return { ...BLANK_FORM, date: getTodayString() };
}

// =============================================================================
// 5. SMALL UI PARTS (lahan lahan reusable components)
// =============================================================================

// Status badge (Paid / Pending / Overdue) — table aani dialog donhi madhe vaparla
function StatusBadge({ status }: { status: PaymentStatus }) {
  const style = STATUS_STYLE[status] ?? STATUS_STYLE.Pending;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold ${style.badge}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      {status || "Pending"}
    </span>
  );
}

// Varchya 4 KPI cards
function KpiCard({
  label,
  value,
  hint,
  icon,
  iconClass,
  valueClass = "text-slate-900",
  hintClass = "text-slate-500",
}: {
  label: string;
  value: ReactNode;
  hint: string;
  icon: ReactNode;
  iconClass: string;
  valueClass?: string;
  hintClass?: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
          {label}
        </span>
        <span
          className={`flex h-9 w-9 items-center justify-center rounded-xl ${iconClass}`}
        >
          {icon}
        </span>
      </div>
      <p className={`mt-3 text-2xl font-extrabold ${valueClass}`}>{value}</p>
      <p className={`mt-1 text-xs font-semibold ${hintClass}`}>{hint}</p>
    </div>
  );
}

// Form field (label + input + error)
function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
        {label}
      </label>
      {children}
      {hint && !error && (
        <p className="mt-1 text-[11px] font-medium text-slate-400">{hint}</p>
      )}
      {error && (
        <p className="mt-1 text-xs font-semibold text-rose-600">{error}</p>
      )}
    </div>
  );
}

// Receipt dialog madhe "label + value" dakhvayla
function DetailItem({
  label,
  icon,
  children,
  fullWidth = false,
}: {
  label: string;
  icon?: ReactNode;
  children: ReactNode;
  fullWidth?: boolean;
}) {
  return (
    <div className={`space-y-1 ${fullWidth ? "col-span-2" : ""}`}>
      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
        {label}
      </p>
      <div className="flex items-center gap-1.5 font-semibold text-slate-800">
        {icon}
        <span>{children}</span>
      </div>
    </div>
  );
}

// =============================================================================
// 6. MAIN PAGE
// =============================================================================

export default function RentPaymentsPage() {
  // ---------------------------------------------------------------------------
  // STATES
  // ---------------------------------------------------------------------------

  // Data
  const [rawPayments, setRawPayments] = useState<Payment[]>([]); // API madhun jashi aali tashi
  const [tenantRecords, setTenantRecords] = useState<TenantOption[]>([]);
  const [leaseRecords, setLeaseRecords] = useState<LeaseOption[]>([]);

  // Set after the initial data request to avoid reading the current time during prerender.
  const [today, setToday] = useState("");

  // Loading + errors
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [pageError, setPageError] = useState("");
  const [formError, setFormError] = useState("");

  // Search / filter / pagination
  const [search, setSearch] = useState("");
  const [statusTab, setStatusTab] = useState<StatusTab>("All");
  const [selectedMonth, setSelectedMonth] = useState<string>("All");
  const [generatingRent, setGeneratingRent] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  // Dialogs
  const [isModalOpen, setIsModalOpen] = useState(false); // Record / Edit dialog
  const [editingPayment, setEditingPayment] = useState<Payment | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null); // Receipt dialog

  // Form (React Hook Form + zod)
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<PaymentFormValues>({
    resolver: zodResolver(paymentSchema),
    defaultValues: BLANK_FORM,
  });

  // ---------------------------------------------------------------------------
  // DATA LOAD: Backend API (/rent-payments + /tenants)
  // ---------------------------------------------------------------------------
  const fetchData = useCallback(() => {
    // Donhi API ekach veli bolavto
    return Promise.allSettled([
      api.get<ListResponse<Payment>>("/rent-payments"),
      api.get<ListResponse<TenantOption>>("/tenants"),
      api.get<ListResponse<LeaseOption>>("/leases"),
    ]);
  }, []);

  const applyData = useCallback(
    (results: Awaited<ReturnType<typeof fetchData>>) => {
      const [paymentsRes, tenantsRes, leasesRes] = results;
      setToday(getTodayString());
      setPageError("");

      if (paymentsRes.status === "fulfilled") {
        setRawPayments(toList(paymentsRes.value));
      } else {
        setPageError(
          "Unable to load rent payments from server. Please check backend connection.",
        );
      }

      if (tenantsRes.status === "fulfilled") {
        setTenantRecords(
          toList(tenantsRes.value).filter((t) => Boolean(t?.name)),
        );
      }
      if (leasesRes.status === "fulfilled") {
        setLeaseRecords(
          toList(leasesRes.value).filter((lease) => Boolean(lease?.tenantName)),
        );
      }

      setLoading(false);
      setRefreshing(false);
    },
    [],
  );

  const loadData = useCallback(
    () => fetchData().then(applyData),
    [applyData, fetchData],
  );

  const refreshData = useCallback(async () => {
    setRefreshing(true);
    await loadData();
  }, [loadData]);

  // Set today's date on page load and fetch data
  useEffect(() => {
    let active = true;

    void fetchData().then((results) => {
      if (active) applyData(results);
    });

    return () => {
      active = false;
    };
  }, [applyData, fetchData]);

  // ---------------------------------------------------------------------------
  // ⭐ AUTO OVERDUE: pratyek payment la displayStatus joDto
  // ---------------------------------------------------------------------------
  const payments: PaymentRow[] = useMemo(
    () =>
      rawPayments.map((p) => ({
        ...p,
        displayStatus: getDisplayStatus(
          p,
          today,
          leaseRecords.find((lease) =>
            (lease.tenantId && p.tenantId && lease.tenantId === p.tenantId) ||
            (lease.tenantName && lease.tenantName.trim().toLowerCase() === p.tenantName.trim().toLowerCase()),
          )?.startDate ?? tenantRecords.find((tenant) =>
            (tenant._id && p.tenantId && tenant._id === p.tenantId) ||
            tenant.name.trim().toLowerCase() === p.tenantName.trim().toLowerCase(),
          )?.moveInDate,
        ),
      })),
    [rawPayments, today, leaseRecords, tenantRecords],
  );

  // Receipt dialog sathi payment — list madhun shodhto, mhanun "Mark Paid" nantar aapoaap update hoto
  const viewingPayment = viewingId
    ? (payments.find((p) => getPaymentId(p) === viewingId) ?? null)
    : null;

  // ---------------------------------------------------------------------------
  // MODAL: Record (Create) & Edit
  // ---------------------------------------------------------------------------
  const openCreateModal = () => {
    setEditingPayment(null);
    setFormError("");
    reset(getEmptyForm());
    setIsModalOpen(true);
  };

  const openEditModal = (payment: Payment) => {
    setEditingPayment(payment);
    setFormError("");
    reset({
      tenantName: payment.tenantName,
      propertyName: payment.propertyName,
      unit: payment.unit,
      amount: payment.amount,
      paymentMethod: PAYMENT_METHODS.includes(payment.paymentMethod)
        ? payment.paymentMethod
        : "UPI",
      reference: payment.reference || "",
      date: (payment.date ?? "").slice(0, 10) || getTodayString(),
      status: payment.status, // database madhli kharee status (Pending), Overdue nahi
    });
    setIsModalOpen(true);
  };

  // Tenant nivadla ki property, unit aani rent aapoaap bhara (fakt navin payment madhe)
  const handleTenantSelect = (tenantName: string) => {
    if (editingPayment) return;

    const match = tenantRecords.find(
      (t) => t.name.trim().toLowerCase() === tenantName.trim().toLowerCase(),
    );
    if (!match) return;

    if (match.propertyName)
      setValue("propertyName", match.propertyName, { shouldValidate: true });
    if (match.unit) setValue("unit", match.unit, { shouldValidate: true });
    if (typeof match.monthlyRent === "number" && match.monthlyRent > 0) {
      setValue("amount", match.monthlyRent, { shouldValidate: true });
    }
  };

  // Form submit: Create kinva Update
  const onSubmit = async (data: PaymentFormValues) => {
    setFormError("");
    const matchedTenant = tenantRecords.find(
      (tenant) =>
        tenant.name.trim().toLowerCase() ===
        data.tenantName.trim().toLowerCase(),
    );

    const payload = {
      tenantId: matchedTenant?._id,
      tenantName: data.tenantName.trim(),
      propertyName: data.propertyName.trim(),
      unit: data.unit.trim(),
      amount: Number(data.amount),
      paymentMethod: data.paymentMethod,
      reference: data.reference?.trim() || "",
      date: data.date,
      status: data.status,
    };

    try {
      if (editingPayment) {
        await api.patch(
          `/rent-payments/${getPaymentId(editingPayment)}`,
          payload,
        );
      } else {
        await api.post("/rent-payments", payload);
      }

      setIsModalOpen(false);
      setEditingPayment(null);
      setCurrentPage(1);
      await refreshData();
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : "Failed to save payment",
      );
    }
  };

  // ---------------------------------------------------------------------------
  // ACTIONS: Mark Paid + Delete
  // ---------------------------------------------------------------------------

  // Pending / Overdue payment ek click var "Paid" kara
  const handleMarkPaid = async (payment: Payment) => {
    const id = getPaymentId(payment);
    if (!id) return;

    try {
      await api.patch(`/rent-payments/${id}/pay`);
      await refreshData(); // list navin yete, status Paid hoto
    } catch (err: unknown) {
      setPageError(
        err instanceof Error ? err.message : "Failed to update payment status",
      );
    }
  };

  // Payment delete kara
  const handleDeletePayment = async (payment: Payment) => {
    const id = getPaymentId(payment);
    if (!id) return;
    if (
      !confirm(`Are you sure you want to delete receipt ${payment.receiptNo}?`)
    )
      return;

    try {
      await api.delete(`/rent-payments/${id}`);
      if (viewingId === id) setViewingId(null);
      await refreshData();
    } catch (err: unknown) {
      setPageError(
        err instanceof Error ? err.message : "Failed to delete payment",
      );
    }
  };

  // Edit madhe junya tenant che naav dropdown madhe nasel tar tyala add kara
  const tenantOptions = useMemo(() => {
    const names = tenantRecords.map((t) => t.name);
    if (editingPayment && !names.includes(editingPayment.tenantName)) {
      return [editingPayment.tenantName, ...names];
    }
    return names;
  }, [tenantRecords, editingPayment]);

  // ---------------------------------------------------------------------------
  // MONTHLY RENT GENERATE (प्रत्येक महिन्याच्या ५ तारखेनुसार)
  // 5-10 तारीख -> Pending, 10 तारखेनंतर -> Overdue
  // ---------------------------------------------------------------------------
  const handleGenerateMonthlyRent = async () => {
    const targetMonth =
      selectedMonth !== "All"
        ? selectedMonth
        : (today || getTodayString()).slice(0, 7);
    if (!targetMonth) return;

    const activeTenants = tenantRecords.filter(
      (t) => t.status !== "inactive" && (Number(t.monthlyRent) || 0) > 0,
    ).filter((t) => {
      const lease = leaseRecords.find((item) =>
        (item.tenantId && t._id && item.tenantId === t._id) ||
        (item.tenantName?.trim().toLowerCase() === t.name.trim().toLowerCase()),
      );
      const tenantStart = lease?.startDate ?? t.moveInDate;
      if (!tenantStart) return true;
      const dueDay = Math.min(31, Math.max(1, Number(lease?.rentDueDay) || 5));
      const startDate = tenantStart.slice(0, 10);
      return `${targetMonth}-${String(dueDay).padStart(2, "0")}` >= startDate;
    });
    if (activeTenants.length === 0) {
      setPageError("No active tenants with monthly rent found.");
      return;
    }

    const currentDay = today || getTodayString();

    const pendingToCreate = activeTenants.filter(
      (t) =>
        !rawPayments.some(
          (p) =>
            (p.date ?? "").startsWith(targetMonth) &&
            p.tenantName.trim().toLowerCase() === t.name.trim().toLowerCase(),
        ),
    );

    if (pendingToCreate.length === 0) {
      alert(`All active tenants already have rent records for ${targetMonth}.`);
      return;
    }

    if (
      !confirm(
        `Generate ${pendingToCreate.length} rent record(s) for ${targetMonth} using each tenant's lease due day?`,
      )
    ) {
      return;
    }

    try {
      setGeneratingRent(true);
      await Promise.all(
        pendingToCreate.map((t) => {
          const lease = leaseRecords.find((item) => {
            if (item.tenantId && t._id) {
              return item.tenantId.toString() === t._id.toString();
            }
            return (
              item.tenantName?.trim().toLowerCase() ===
              t.name.trim().toLowerCase()
            );
          });
          const dueDay = Math.min(
            31,
            Math.max(1, Number(lease?.rentDueDay) || 5),
          );
          const dueDate = `${targetMonth}-${String(dueDay).padStart(2, "0")}`;
          const initialStatus: PaymentStatus =
            currentDay > dueDate ? "Overdue" : "Pending";

          return api.post("/rent-payments", {
            tenantId: t._id,
            tenantName: t.name.trim(),
            propertyName: (t.propertyName || "General").trim(),
            unit: (t.unit || "N/A").trim(),
            amount: Number(t.monthlyRent),
            paymentMethod: "UPI",
            reference: "",
            date: dueDate,
            status: initialStatus,
          });
        }),
      );
      setSelectedMonth(targetMonth);
      setCurrentPage(1);
      await refreshData();
    } catch (err: unknown) {
      setPageError(
        err instanceof Error ? err.message : "Failed to generate monthly rent",
      );
    } finally {
      setGeneratingRent(false);
    }
  };

  // ---------------------------------------------------------------------------
  // KPI TOTALS (निवडलेल्या महिन्यानुसार आणि displayStatus वर आधारित)
  // ---------------------------------------------------------------------------
  const monthPayments = useMemo(
    () =>
      selectedMonth === "All"
        ? payments
        : payments.filter((p) => (p.date ?? "").startsWith(selectedMonth)),
    [payments, selectedMonth],
  );

  const sumByStatus = (status: PaymentStatus) =>
    monthPayments
      .filter(
        (p) =>
          (p.displayStatus || "Pending").toLowerCase() === status.toLowerCase(),
      )
      .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

  const countByStatus = (tab: StatusTab) =>
    tab === "All"
      ? monthPayments.length
      : monthPayments.filter(
          (p) =>
            (p.displayStatus || "Pending").toLowerCase() === tab.toLowerCase(),
        ).length;

  const totalCollected = sumByStatus("Paid");
  const totalPending = sumByStatus("Pending");
  const totalOverdue = sumByStatus("Overdue");

  // ---------------------------------------------------------------------------
  // SEARCH + FILTER + PAGINATION
  // ---------------------------------------------------------------------------

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();

    return monthPayments.filter((item) => {
      // Normalize status before comparing
      const paymentStatus = String(
        item.displayStatus || item.status || "Pending",
      )
        .trim()
        .toLowerCase();

      const selectedStatus = statusTab.toLowerCase();

      const matchesStatus =
        statusTab === "All" || paymentStatus === selectedStatus;

      const matchesSearch =
        !q ||
        [item.tenantName, item.propertyName, item.receiptNo, item.unit].some(
          (value) =>
            String(value ?? "")
              .toLowerCase()
              .includes(q),
        );

      return matchesStatus && matchesSearch;
    });
  }, [monthPayments, search, statusTab]);

  const totalPages = Math.ceil(filtered.length / itemsPerPage);
  const safePage = totalPages > 0 ? Math.min(currentPage, totalPages) : 1;
  const startIndex = (safePage - 1) * itemsPerPage;
  const paginated = filtered.slice(startIndex, startIndex + itemsPerPage);

  // ---------------------------------------------------------------------------
  // LOADING SCREEN
  // ---------------------------------------------------------------------------
  if (loading) {
    return (
      <div className="flex min-h-[400px] flex-col items-center justify-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
        <p className="text-sm font-bold text-slate-600">
          Loading rent payments from database...
        </p>
      </div>
    );
  }

  // ===========================================================================
  // UI
  // ===========================================================================
  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-4 font-sans sm:px-6 lg:px-8">
      {/* ------------------------------ HEADER ------------------------------ */}
      <div className="flex flex-col gap-4 rounded-3xl p-6 text-black shadow-lg sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15">
            <Wallet className="h-6 w-6" />
          </span>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Rent & Payments
            </h1>
            <p className="mt-0.5 text-sm font-medium text-indigo-600">
              Track collections, pending rent and overdue dues
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="default"
            onClick={handleGenerateMonthlyRent}
            disabled={generatingRent}
            className="cursor-pointer gap-2 rounded-xl border border-purple-300/40 bg-gradient-to-r from-purple-600 to-indigo-600 px-5 font-semibold text-white shadow-md transition-all duration-300 hover:scale-105 hover:from-purple-700 hover:to-indigo-700 hover:shadow-lg disabled:opacity-50"
          >
            <Calendar className="h-4 w-4" />
            {generatingRent ? "Generating..." : "Generate Monthly Rent"}
          </Button>

          <Button
            onClick={openCreateModal}
            className="cursor-pointer gap-2 rounded-xl bg-white font-bold text-indigo-700 shadow-md hover:bg-indigo-50"
          >
            <Plus className="h-4 w-4" /> Record Payment
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={refreshData}
            disabled={refreshing}
            className="cursor-pointer gap-2 rounded-xl border-gray-300 bg-gray-100 font-bold text-gray-800 shadow-sm transition-all hover:border-gray-400 hover:bg-gray-200 hover:text-gray-900 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
            {refreshing ? "Refreshing..." : "Refresh"}
          </Button>
        </div>
      </div>

      {/* ------------------------------ ERROR BANNER ------------------------------ */}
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

      {/* ------------------------------ KPI CARDS ------------------------------ */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Collected"
          value={formatRupees(totalCollected)}
          hint={`${countByStatus("Paid")} paid receipts`}
          icon={<CheckCircle2 className="h-5 w-5" />}
          iconClass="bg-emerald-100 text-emerald-600"
        />
        <KpiCard
          label="Pending"
          value={formatRupees(totalPending)}
          hint={`${countByStatus("Pending")} awaiting payment`}
          hintClass="text-amber-700"
          icon={<Clock className="h-5 w-5" />}
          iconClass="bg-amber-100 text-amber-600"
        />
        <KpiCard
          label="Overdue"
          value={formatRupees(totalOverdue)}
          valueClass="text-rose-600"
          hint={`${countByStatus("Overdue")} need follow-up`}
          hintClass="text-rose-500"
          icon={<AlertCircle className="h-5 w-5" />}
          iconClass="bg-rose-100 text-rose-600"
        />
        <KpiCard
          label="Transactions"
          value={payments.length}
          hint="Total receipts logged"
          icon={<ReceiptText className="h-5 w-5" />}
          iconClass="bg-indigo-100 text-indigo-600"
        />
      </div>

      {/* ------------------------- SEARCH + STATUS TABS ------------------------- */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by tenant, property, unit or receipt..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
            className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-4 text-sm font-medium text-slate-800 outline-none placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Month Filter */}
          <div className="flex items-center gap-1.5">
            <input
              type="month"
              value={selectedMonth === "All" ? "" : selectedMonth}
              onChange={(e) => {
                setSelectedMonth(e.target.value || "All");
                setCurrentPage(1);
              }}
              title="Filter by month"
              className="h-9 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-slate-700 outline-none focus:border-indigo-500 focus:bg-white"
            />
            {selectedMonth !== "All" && (
              <button
                type="button"
                onClick={() => {
                  setSelectedMonth("All");
                  setCurrentPage(1);
                }}
                className="cursor-pointer rounded-xl bg-slate-100 px-2.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-200"
              >
                All Months
              </button>
            )}
          </div>

          {STATUS_TABS.map((tab) => {
            const isActive = statusTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setStatusTab(tab);
                  setCurrentPage(1);
                }}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-all ${
                  isActive
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {tab}
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] ${
                    isActive ? "bg-white/20" : "bg-white text-slate-500"
                  }`}
                >
                  {countByStatus(tab)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ------------------------------ PAYMENTS TABLE ------------------------------ */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/75 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <th className="py-3.5 pl-6 pr-4">Receipt & Tenant</th>
                <th className="px-4 py-3.5">Property</th>
                <th className="px-4 py-3.5">Amount</th>
                <th className="px-4 py-3.5">Method</th>
                <th className="px-4 py-3.5">Date</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="py-3.5 pl-4 pr-6 text-right">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {/* Kahich nasel tar empty state */}
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-16 text-center">
                    <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                      <ReceiptText className="h-6 w-6" />
                    </span>
                    <p className="mt-3 text-sm font-bold text-slate-700">
                      {payments.length === 0
                        ? "No payments recorded yet"
                        : "No payments match your search"}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      {payments.length === 0
                        ? 'Click "Record Payment" to add the first one.'
                        : "Try a different search or status."}
                    </p>
                  </td>
                </tr>
              ) : (
                paginated.map((item) => {
                  const id = getPaymentId(item);
                  const isOverdue = item.displayStatus === "Overdue";

                  return (
                    <tr
                      key={id || item.receiptNo}
                      onClick={() => setViewingId(id)}
                      className="cursor-pointer transition hover:bg-indigo-50/40"
                    >
                      {/* Receipt + tenant */}
                      <td className="py-4 pl-6 pr-4">
                        <div className="flex items-center gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-bold text-indigo-700">
                            {item.tenantName.charAt(0).toUpperCase()}
                          </span>
                          <div>
                            <p className="font-mono text-[11px] font-bold text-slate-400">
                              {item.receiptNo}
                            </p>
                            <p className="font-bold text-slate-900">
                              {item.tenantName}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Property + unit */}
                      <td className="px-4 py-4">
                        <p className="font-semibold text-slate-800">
                          {item.propertyName}
                        </p>
                        <p className="text-xs font-bold text-slate-400">
                          {item.unit}
                        </p>
                      </td>

                      {/* Amount */}
                      <td className="whitespace-nowrap px-4 py-4 font-extrabold text-slate-900">
                        {formatRupees(item.amount)}
                      </td>

                      {/* Method */}
                      <td className="px-4 py-4">
                        {item.displayStatus === "Paid" ? (
                          <>
                            <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-700">
                              {METHOD_ICON[item.paymentMethod]}
                              {item.paymentMethod}
                            </span>
                            {item.reference && (
                              <p className="mt-1 text-[11px] font-medium text-slate-400">
                                Ref: {item.reference}
                              </p>
                            )}
                          </>
                        ) : (
                          <span className="text-xs font-medium text-slate-400">
                            —
                          </span>
                        )}
                      </td>

                      {/* Date */}
                      <td className="whitespace-nowrap px-4 py-4 text-xs font-medium text-slate-500">
                        {formatDisplayDate(item.date)}
                      </td>

                      {/* Status (Overdue asel tar kiti divas zale te pan dakhavto) */}
                      <td className="px-4 py-4">
                        <StatusBadge status={item.displayStatus} />
                        {isOverdue && (
                          <p className="mt-1 text-[11px] font-bold text-rose-500">
                            {getDaysLate(item.date, today)} day(s) late
                          </p>
                        )}
                      </td>

                      {/* Actions — e.stopPropagation() mhanje button dabla tar row click hot nahi */}
                      <td className="py-4 pl-4 pr-6 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {item.displayStatus !== "Paid" && (
                            <button
                              type="button"
                              title="Mark as paid"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleMarkPaid(item);
                              }}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" /> Mark Paid
                            </button>
                          )}

                          <button
                            type="button"
                            title="Download / print receipt"
                            onClick={(e) => {
                              e.stopPropagation();
                              printReceipt(item);
                            }}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:text-indigo-600"
                          >
                            <Download className="h-3.5 w-3.5" /> Receipt
                          </button>

                          <button
                            type="button"
                            title="Edit payment"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditModal(item);
                            }}
                            className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition hover:bg-indigo-50 hover:text-indigo-600"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>

                          <button
                            type="button"
                            title="Delete payment"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeletePayment(item);
                            }}
                            className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* ----------------------------- PAGINATION ----------------------------- */}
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
              {Math.min(startIndex + itemsPerPage, filtered.length)} of{" "}
              {filtered.length} payments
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
                        setCurrentPage((p) => Math.min(p + 1, totalPages));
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

      {/* ------------------------- RECEIPT DETAILS DIALOG ------------------------- */}
      <Dialog
        open={!!viewingPayment}
        onOpenChange={(open) => {
          if (!open) setViewingId(null);
        }}
      >
        <DialogContent className="overflow-hidden rounded-2xl border-0 bg-white p-0 shadow-2xl sm:max-w-lg">
          {viewingPayment && (
            <>
              <DialogHeader className="border-b border-slate-100 bg-slate-50/80 px-6 py-5">
                <div className="flex items-center gap-3 pr-6">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600">
                    <ReceiptText size={22} />
                  </span>
                  <div>
                    <DialogTitle className="text-lg font-bold text-slate-900">
                      {viewingPayment.receiptNo}
                    </DialogTitle>
                    <DialogDescription className="mt-0.5 text-xs text-slate-500">
                      Rent Payment Receipt Details
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              <div className="space-y-4 px-6 py-5">
                {/* Amount + Status */}
                <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 p-4">
                  <div>
                    <p className="text-xs font-medium text-slate-500">Amount</p>
                    <p className="mt-0.5 text-2xl font-bold text-slate-900">
                      {formatRupees(viewingPayment.amount)}
                    </p>
                  </div>
                  <StatusBadge status={viewingPayment.displayStatus} />
                </div>

                {/* Details */}
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <DetailItem
                    label="Tenant"
                    icon={
                      <User className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    }
                  >
                    {viewingPayment.tenantName}
                  </DetailItem>

                  <DetailItem
                    label="Property & Unit"
                    icon={
                      <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    }
                  >
                    {viewingPayment.propertyName} ({viewingPayment.unit})
                  </DetailItem>

                  <DetailItem
                    label={
                      viewingPayment.displayStatus === "Paid"
                        ? "Payment Date"
                        : "Due Date"
                    }
                    icon={
                      <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    }
                  >
                    {formatDisplayDate(viewingPayment.date)}
                  </DetailItem>

                  <DetailItem
                    label="Payment Mode"
                    icon={
                      viewingPayment.paymentMethod
                        ? METHOD_ICON[viewingPayment.paymentMethod]
                        : undefined
                    }
                  >
                    {viewingPayment.paymentMethod || "—"}
                  </DetailItem>

                  {viewingPayment.reference && (
                    <DetailItem label="Reference / Transaction ID" fullWidth>
                      <span className="font-mono text-xs">
                        {viewingPayment.reference}
                      </span>
                    </DetailItem>
                  )}
                </div>

                {viewingPayment.receiptImage && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                      Payment Screenshot
                    </p>
                    <img
                      src={resolveImageUrl(viewingPayment.receiptImage)}
                      alt="Payment Receipt Screenshot"
                      className="max-h-64 w-full rounded-xl border border-slate-200 object-contain bg-slate-50"
                    />
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* ------------------------- RECORD / EDIT PAYMENT DIALOG ------------------------- */}
      <Dialog
        open={isModalOpen}
        onOpenChange={(open) => {
          setIsModalOpen(open);
          if (!open) {
            setEditingPayment(null);
            setFormError("");
          }
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl border-0 bg-white p-0 shadow-2xl sm:max-w-lg">
          <DialogHeader className="border-b border-slate-100 bg-slate-50/80 px-6 py-5">
            <div className="flex items-center gap-3 pr-6">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600">
                <Wallet size={22} />
              </span>
              <div>
                <DialogTitle className="text-lg font-bold text-slate-900">
                  {editingPayment
                    ? `Edit Payment · ${editingPayment.receiptNo}`
                    : "Record Payment"}
                </DialogTitle>
                <DialogDescription className="mt-0.5 text-xs text-slate-500">
                  {editingPayment
                    ? "Update payment details and save to database."
                    : "Select a tenant to auto-fill property, unit and rent."}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <form
            onSubmit={handleSubmit(onSubmit)}
            className="space-y-4 px-6 py-5"
          >
            {/* Tenant */}
            <Field label="Tenant *" error={errors.tenantName?.message}>
              {tenantOptions.length > 0 ? (
                <select
                  {...register("tenantName", {
                    onChange: (e) => handleTenantSelect(e.target.value),
                  })}
                  className={inputClass(!!errors.tenantName)}
                >
                  <option value="">Select a tenant</option>
                  {tenantOptions.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  placeholder="Tenant full name"
                  {...register("tenantName")}
                  className={inputClass(!!errors.tenantName)}
                />
              )}
            </Field>

            {/* Property + Unit */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Property *" error={errors.propertyName?.message}>
                <input
                  type="text"
                  placeholder="Property name"
                  {...register("propertyName")}
                  className={inputClass(!!errors.propertyName)}
                />
              </Field>
              <Field label="Unit / Flat *" error={errors.unit?.message}>
                <input
                  type="text"
                  placeholder="e.g. Flat 204"
                  {...register("unit")}
                  className={inputClass(!!errors.unit)}
                />
              </Field>
            </div>

            {/* Amount + Date */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Amount (₹) *" error={errors.amount?.message}>
                <input
                  type="number"
                  min={0}
                  placeholder="e.g. 35000"
                  {...register("amount", { setValueAs: toNumber })}
                  className={inputClass(!!errors.amount)}
                />
              </Field>
              <Field
                label="Date *"
                error={errors.date?.message}
                hint="Pending until due date; then overdue."
              >
                <input
                  type="date"
                  {...register("date")}
                  className={inputClass(!!errors.date)}
                />
              </Field>
            </div>

            {/* Method + Status */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Payment Mode" error={errors.paymentMethod?.message}>
                <select
                  {...register("paymentMethod")}
                  className={inputClass(!!errors.paymentMethod)}
                >
                  <option value="UPI">UPI (Google Pay, PhonePe, Paytm)</option>
                  <option value="Bank Transfer">
                    Bank Transfer (NEFT/IMPS)
                  </option>
                  <option value="Cheque">Cheque</option>
                  <option value="Cash">Cash</option>
                </select>
              </Field>
              <Field label="Status" error={errors.status?.message}>
                <select
                  {...register("status")}
                  className={inputClass(!!errors.status)}
                >
                  <option value="Paid">Paid</option>
                  <option value="Pending">Pending</option>
                  <option value="Overdue">Overdue</option>
                </select>
              </Field>
            </div>

            {/* Reference */}
            <Field
              label="Reference / Cheque No. (Optional)"
              error={errors.reference?.message}
            >
              <input
                type="text"
                placeholder="UPI ref, cheque number..."
                {...register("reference")}
                className={inputClass(!!errors.reference)}
              />
            </Field>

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
                disabled={isSubmitting}
                className="cursor-pointer rounded-xl bg-indigo-600 font-bold text-white shadow-md hover:bg-indigo-700"
              >
                {isSubmitting
                  ? "Saving..."
                  : editingPayment
                    ? "Update Payment"
                    : "Save Payment"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
