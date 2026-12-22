
"use client";

import {
  useEffect,
  useMemo,
  useState,
  Suspense,
  type ComponentType,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertCircle,
  Banknote,
  Building2,
  Bell,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  FileText,
  Home,
  LayoutDashboard,
  Loader2,
  Lock,
  ReceiptText,
  RefreshCw,
  Smartphone,
  UserRound,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useTenantPortalStore } from "@/lib/stores/useTenantPortalStore";
import { api } from "@/lib/api-client";

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

type PaymentStatus = "Paid" | "Pending" | "Overdue" | "Submitted";
type PaymentFilter = "All" | "Paid" | "Pending" | "Overdue";
type IconType = ComponentType<{ className?: string }>;

type Payment = {
  _id?: string;
  id?: string;
  receiptNo: string;
  tenantName: string;
  propertyName: string;
  unit: string;
  amount: number;
  paymentMethod: string;
  reference?: string;
  date: string;
  status: PaymentStatus;
  virtual?: boolean;
  submittedByTenant?: boolean;
  receiptImage?: string;
  rentDueDay?: number;
};

type PayOption = {
  id: string;
  title: string;
  dueText: string;
  overdue: boolean;
  amount: number;
  date: string;
  isNew?: boolean;
};

type PaymentFormProps = {
  tenantId?: string;
  tenantName?: string;
  propertyName?: string;
  unit?: string;
  options: PayOption[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onSuccess: (message: string) => void;
};

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);

function parseLocalDate(value?: string) {
  if (!value) return null;

  const plain = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

  const date = plain
    ? new Date(
      Number(plain[1]),
      Number(plain[2]) - 1,
      Number(plain[3]),
    )
    : new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
}

function toDateString(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${date.getFullYear()}-${month}-${day}`;
}

function formatDate(value?: string | Date) {
  if (!value) return "Not available";

  const date =
    value instanceof Date ? value : parseLocalDate(value);

  if (!date) return String(value);

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatMonth(value?: string) {
  if (!value) return "Rent payment";

  const date = parseLocalDate(value);

  if (!date) return "Rent payment";

  return date.toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });
}

const getPaymentId = (payment: Payment) =>
  payment.id ?? payment._id;

function getDueDate(payment: Payment) {
  const date = parseLocalDate(payment.date);

  if (!date) return null;

  const dueDay = Math.min(
    31,
    Math.max(1, Number(payment.rentDueDay) || 5),
  );

  return payment.virtual
    ? new Date(date.getFullYear(), date.getMonth(), dueDay)
    : date;
}

function daysUntilDue(payment: Payment) {
  const dueDate = getDueDate(payment);

  if (!dueDate) return null;

  const now = new Date();

  const today = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  );

  return Math.round(
    (dueDate.getTime() - today.getTime()) / 86400000,
  );
}

function effectiveStatus(payment: Payment, leaseStartDate?: string): PaymentStatus {
  const leaseStart = parseLocalDate(leaseStartDate);
  const paymentDue = parseLocalDate(payment.date);
  if (leaseStart && paymentDue && paymentDue < leaseStart && payment.status !== "Paid") return "Pending";
  if (payment.status === "Paid") return "Paid";

  if (payment.submittedByTenant) return "Submitted";

  if (payment.status === "Overdue") return "Overdue";

  const days = daysUntilDue(payment);

  return days !== null && days < 0
    ? "Overdue"
    : "Pending";
}

function dueText(payment: Payment) {
  const days = daysUntilDue(payment);

  if (days === null) return "";

  if (days > 1) return `Due in ${days} days`;

  if (days === 1) return "Due tomorrow";

  if (days === 0) return "Due today";

  return `${Math.abs(days)} ${Math.abs(days) === 1 ? "day" : "days"
    } overdue`;
}

// -----------------------------------------------------------------------------
// Status styles
// -----------------------------------------------------------------------------

const STATUS_STYLE: Record<
  PaymentStatus,
  { badge: string; dot: string }
> = {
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
  Submitted: {
    badge: "bg-sky-50 text-sky-700 border-sky-200",
    dot: "bg-sky-500",
  },
};

function StatusBadge({ status }: { status: PaymentStatus }) {
  const style = STATUS_STYLE[status] ?? STATUS_STYLE.Pending;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium ${style.badge}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${style.dot}`}
      />
      {status}
    </span>
  );
}

// -----------------------------------------------------------------------------
// Navigation
// -----------------------------------------------------------------------------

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

const CARD =
  "rounded-xl border border-slate-200 bg-white shadow-xs";

const FOCUS =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600";

// -----------------------------------------------------------------------------
// Alert
// -----------------------------------------------------------------------------

function Alert({
  tone,
  message,
  onClose,
}: {
  tone: "error" | "success";
  message: string;
  onClose: () => void;
}) {
  const error = tone === "error";

  return (
    <div
      role={error ? "alert" : "status"}
      className={`flex items-center gap-3 rounded-lg border px-4 py-3 text-sm ${error
          ? "border-rose-200 bg-rose-50 text-rose-800"
          : "border-emerald-200 bg-emerald-50 text-emerald-800"
        }`}
    >
      {error ? (
        <AlertCircle className="h-4 w-4 shrink-0" />
      ) : (
        <CheckCircle2 className="h-4 w-4 shrink-0" />
      )}

      <span className="flex-1">{message}</span>

      <button
        type="button"
        aria-label="Dismiss"
        onClick={onClose}
        className={`cursor-pointer rounded p-1 hover:bg-black/5 ${FOCUS}`}
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

// -----------------------------------------------------------------------------
// Statistics card
// -----------------------------------------------------------------------------

function Stat({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint?: ReactNode;
  tone?: string;
}) {
  return (
    <div className="px-5 py-4">
      <dt className="text-xs font-medium text-slate-500">
        {label}
      </dt>

      <dd
        className={`mt-1 text-xl font-semibold tabular-nums tracking-tight ${tone ?? "text-slate-900"
          }`}
      >
        {value}
      </dd>

      {hint && (
        <p className="mt-0.5 text-xs text-slate-500">
          {hint}
        </p>
      )}
    </div>
  );
}

// -----------------------------------------------------------------------------
// Payment methods
// -----------------------------------------------------------------------------

const METHODS: Array<{
  value: string;
  hint: string;
  icon: IconType;
  needsRef: boolean;
  refLabel: string;
}> = [
    {
      value: "UPI",
      hint: "GPay, PhonePe, Paytm",
      icon: Smartphone,
      needsRef: true,
      refLabel: "UPI transaction ID",
    },
    {
      value: "Bank Transfer",
      hint: "NEFT, IMPS, RTGS",
      icon: Building2,
      needsRef: true,
      refLabel: "Bank reference (UTR)",
    },
    {
      value: "Cash",
      hint: "Handed to landlord",
      icon: Banknote,
      needsRef: false,
      refLabel: "Note (optional)",
    },
    {
      value: "Cheque",
      hint: "Cheque payment",
      icon: FileText,
      needsRef: true,
      refLabel: "Cheque number",
    },
  ];

// -----------------------------------------------------------------------------
// Tenant payment form
// -----------------------------------------------------------------------------

function TenantPaymentForm(props: PaymentFormProps) {
  const {
    options,
    selectedId,
    onSelect,
    onSuccess,
  } = props;

  const [method, setMethod] = useState(METHODS[0].value);
  const [reference, setReference] = useState("");
  const [customAmount, setCustomAmount] = useState("");
  const [screenshot, setScreenshot] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const selected =
    options.find((option) => option.id === selectedId) ??
    options[0];

  const active =
    METHODS.find((item) => item.value === method) ??
    METHODS[0];

  useEffect(() => {
    if (
      options.length > 0 &&
      !options.some((option) => option.id === selectedId)
    ) {
      onSelect(options[0].id);
    }
  }, [options, selectedId, onSelect]);

  if (!selected) {
    return (
      <section className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-4">
        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />

        <div>
          <p className="text-sm font-semibold text-emerald-900">
            You are all paid up
          </p>

          <p className="text-sm text-emerald-800">
            There is no rent to pay right now.
          </p>
        </div>
      </section>
    );
  }

  const amount =
    selected.isNew && customAmount !== ""
      ? Number(customAmount)
      : selected.amount;

  const refMissing =
    active.needsRef && reference.trim().length === 0;

  function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    event.target.value = "";

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError("Choose an image file (PNG or JPG).");
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setError("This image is larger than 2 MB.");
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      setScreenshot(String(reader.result));
      setError("");
    };

    reader.onerror = () => {
      setError("Unable to read the selected image.");
    };

    reader.readAsDataURL(file);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selected || submitting) return;

    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter a valid rent amount.");
      return;
    }

    if (refMissing) {
      setError(
        `Enter the ${active.refLabel.toLowerCase()} so your landlord can match this payment.`,
      );
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      const payload = {
        paymentMethod: method,
        reference: reference.trim() || undefined,
        receiptImage: screenshot || undefined,
        submittedByTenant: true,
        status: "Pending",
      };

      if (selected.isNew) {
        await api.post("/rent-payments", {
          tenantId: props.tenantId,
          tenantName: props.tenantName,
          propertyName: props.propertyName,
          unit: props.unit,
          amount,
          ...payload,
          date: selected.date,
        });
      } else {
        await api.patch(
          `/rent-payments/${selected.id}`,
          payload,
        );
      }

      setReference("");
      setCustomAmount("");
      setScreenshot("");

      onSuccess(
        `Payment for ${selected.title} submitted. It will show as Paid once your landlord confirms it.`,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "We could not submit this payment. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
      <div className="border-b border-slate-200 px-5 py-4">
        <h2 className="text-base font-semibold tracking-tight">
          Pay rent
        </h2>

        <p className="mt-0.5 text-sm text-slate-500">
          Submit your payment details. Your landlord will confirm
          the payment.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid lg:grid-cols-5">
        <div className="space-y-6 p-5 lg:col-span-3">
          {options.length > 1 && (
            <div>
              <label
                htmlFor="pay-for"
                className="text-sm font-medium text-slate-900"
              >
                Pay for
              </label>

              <select
                id="pay-for"
                value={selected.id}
                onChange={(event) =>
                  onSelect(event.target.value)
                }
                className={`mt-2 h-10 w-full cursor-pointer rounded-lg border border-slate-300 bg-white px-3 text-sm ${FOCUS}`}
              >
                {options.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.title} - {formatCurrency(option.amount)} (
                    {option.dueText})
                  </option>
                ))}
              </select>
            </div>
          )}

          {selected.isNew && (
            <div>
              <label
                htmlFor="pay-amount"
                className="text-sm font-medium text-slate-900"
              >
                Amount (INR)
              </label>

              <input
                id="pay-amount"
                type="number"
                inputMode="numeric"
                min={1}
                value={
                  customAmount !== ""
                    ? customAmount
                    : selected.amount || ""
                }
                onChange={(event) => {
                  setCustomAmount(event.target.value);
                  setError("");
                }}
                className={`mt-2 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm tabular-nums ${FOCUS}`}
              />

              <p className="mt-1.5 text-xs text-slate-500">
                Your monthly rent is filled in automatically.
              </p>
            </div>
          )}

          <fieldset>
            <legend className="text-sm font-medium text-slate-900">
              Payment method
            </legend>

            <div className="mt-2 grid grid-cols-2 gap-2">
              {METHODS.map((item) => {
                const checked = item.value === method;

                return (
                  <label
                    key={item.value}
                    className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-indigo-600 ${checked
                        ? "border-indigo-600 bg-indigo-50"
                        : "border-slate-200 hover:bg-slate-50"
                      }`}
                  >
                    <input
                      type="radio"
                      name="payment-method"
                      value={item.value}
                      checked={checked}
                      onChange={() => {
                        setMethod(item.value);
                        setError("");
                      }}
                      className="sr-only"
                    />

                    <item.icon
                      className={`mt-0.5 h-4 w-4 shrink-0 ${checked
                          ? "text-indigo-600"
                          : "text-slate-400"
                        }`}
                    />

                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-slate-900">
                        {item.value}
                      </span>

                      <span className="block truncate text-xs text-slate-500">
                        {item.hint}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div>
            <label
              htmlFor="pay-ref"
              className="text-sm font-medium text-slate-900"
            >
              {active.refLabel}
            </label>

            <input
              id="pay-ref"
              type="text"
              value={reference}
              onChange={(event) => {
                setReference(event.target.value);
                setError("");
              }}
              autoComplete="off"
              placeholder={
                active.needsRef
                  ? "Enter the number from your receipt or app"
                  : "Add a note for your landlord"
              }
              aria-invalid={Boolean(error) && refMissing}
              className={`mt-2 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm placeholder:text-slate-400 ${FOCUS}`}
            />

            <p className="mt-1.5 text-xs text-slate-500">
              {active.needsRef
                ? "Your landlord uses this to match the payment."
                : "Cash payments do not need a reference."}
            </p>
          </div>

          <div>
            <label
              htmlFor="pay-shot"
              className="text-sm font-medium text-slate-900"
            >
              Payment screenshot{" "}
              <span className="font-normal text-slate-500">
                (optional)
              </span>
            </label>

            {screenshot ? (
              <div className="mt-2 flex items-start gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={screenshot}
                  alt="Payment screenshot preview"
                  className="h-24 w-24 rounded-lg border border-slate-200 object-cover"
                />

                <button
                  type="button"
                  onClick={() => setScreenshot("")}
                  className={`cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 ${FOCUS}`}
                >
                  Remove
                </button>
              </div>
            ) : (
              <input
                id="pay-shot"
                type="file"
                accept="image/*"
                onChange={handleFile}
                className="mt-2 block w-full cursor-pointer text-sm text-slate-600 file:mr-3 file:cursor-pointer file:rounded-lg file:border file:border-slate-300 file:bg-white file:px-3 file:py-2 file:text-sm file:font-medium file:text-slate-700 hover:file:bg-slate-50"
              />
            )}

            <p className="mt-1.5 text-xs text-slate-500">
              Maximum image size: 2 MB.
            </p>
          </div>
        </div>

        <aside className="flex flex-col gap-4 border-t border-slate-200 bg-slate-50 p-5 lg:col-span-2 lg:border-l lg:border-t-0">
          <h3 className="text-sm font-medium text-slate-900">
            Summary
          </h3>

          <dl className="space-y-2.5 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Rent for</dt>
              <dd className="font-medium text-slate-900">
                {selected.title}
              </dd>
            </div>

            {(props.propertyName || props.unit) && (
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Property</dt>
                <dd className="text-right font-medium text-slate-900">
                  {[props.propertyName, props.unit]
                    .filter(Boolean)
                    .join(", ")}
                </dd>
              </div>
            )}

            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Due</dt>
              <dd
                className={`font-medium ${selected.overdue
                    ? "text-rose-600"
                    : "text-slate-900"
                  }`}
              >
                {selected.dueText}
              </dd>
            </div>

            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Method</dt>
              <dd className="font-medium text-slate-900">
                {method}
              </dd>
            </div>
          </dl>

          <div className="flex items-baseline justify-between border-t border-slate-200 pt-4">
            <span className="text-sm font-medium text-slate-900">
              Total
            </span>

            <span className="text-2xl font-semibold tabular-nums tracking-tight">
              {formatCurrency(amount)}
            </span>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className={`inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-indigo-600 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS}`}
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}

            {submitting
              ? "Submitting..."
              : `Submit payment of ${formatCurrency(amount)}`}
          </button>

          <p className="flex items-center justify-center gap-1.5 text-xs text-slate-500">
            <Lock className="h-3 w-3" />
            Submit only after you have actually paid.
          </p>
        </aside>
      </form>
    </section>
  );
}

// -----------------------------------------------------------------------------
// Main page
// -----------------------------------------------------------------------------

function PaymentsPageContent() {
  const pathname = usePathname();

  const tenant = useTenantPortalStore(
    (state) => state.tenant,
  );

  const lease = useTenantPortalStore(
    (state) => state.lease,
  );

  const rawPayments = useTenantPortalStore(
    (state) => state.payments,
  );

  const loading = useTenantPortalStore(
    (state) => state.loading,
  );

  const fetchPortalData = useTenantPortalStore(
    (state) => state.fetchPortalData,
  );

  // ---------------------------------------------------------------------------
  // Actual payment records + virtual rent when no current-month record exists
  // ---------------------------------------------------------------------------

  const payments = useMemo(() => {
    const real = (rawPayments as Payment[]).map((payment) => {
      const withDueDay = {
        ...payment,
        rentDueDay: lease?.rentDueDay ?? 5,
      };

      return {
        ...withDueDay,
        status: effectiveStatus(withDueDay, lease?.startDate ?? tenant?.moveInDate),
      };
    });

    const rent = Number(
      tenant?.monthlyRent || lease?.monthlyRent || 0,
    );

    if (!tenant || rent <= 0) return real;

    const now = new Date();

    const hasThisMonth = real.some((payment) => {
      const date = parseLocalDate(payment.date);

      return (
        !!date &&
        date.getFullYear() === now.getFullYear() &&
        date.getMonth() === now.getMonth()
      );
    });

    if (hasThisMonth) return real;

    const first = toDateString(
      new Date(now.getFullYear(), now.getMonth(), 1),
    );

    const virtual: Payment = {
      _id: `virtual-${now.getFullYear()}-${now.getMonth()}`,
      receiptNo: "",
      tenantName: tenant.name ?? "",
      propertyName: tenant.propertyName ?? "",
      unit: tenant.unit ?? "",
      amount: rent,
      paymentMethod: "",
      date: first,
      status: "Pending",
      virtual: true,
      rentDueDay: lease?.rentDueDay ?? 5,
    };

    return [
      ...real,
      {
        ...virtual,
        status: effectiveStatus(virtual, lease?.startDate ?? tenant?.moveInDate),
      },
    ];
  }, [rawPayments, tenant, lease]);

  const [filter, setFilter] = useState<PaymentFilter>("All");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [actionSuccess, setActionSuccess] = useState("");

  useEffect(() => {
    void fetchPortalData();
  }, [fetchPortalData]);

  // ---------------------------------------------------------------------------
  // Calculations
  // ---------------------------------------------------------------------------

  const paidPayments = useMemo(
    () => payments.filter((payment) => payment.status === "Paid"),
    [payments],
  );

  const pendingPayments = useMemo(
    () =>
      payments.filter(
        (payment) =>
          payment.status === "Pending" ||
          payment.status === "Overdue",
      ),
    [payments],
  );

  const awaitingPayments = useMemo(
    () =>
      payments.filter(
        (payment) => payment.status === "Submitted",
      ),
    [payments],
  );

  const awaitingAmount = useMemo(
    () =>
      awaitingPayments.reduce(
        (total, payment) =>
          total + Number(payment.amount || 0),
        0,
      ),
    [awaitingPayments],
  );

  const overdueCount = useMemo(
    () =>
      payments.filter(
        (payment) => payment.status === "Overdue",
      ).length,
    [payments],
  );

  const totalPaid = useMemo(
    () =>
      paidPayments.reduce(
        (total, payment) =>
          total + Number(payment.amount || 0),
        0,
      ),
    [paidPayments],
  );

  const outstanding = useMemo(
    () =>
      pendingPayments.reduce(
        (total, payment) =>
          total + Number(payment.amount || 0),
        0,
      ),
    [pendingPayments],
  );

  const totalBilled =
    totalPaid + outstanding + awaitingAmount;

  const paidShare =
    totalBilled > 0
      ? Math.round((totalPaid / totalBilled) * 100)
      : 0;

  const lastPaid = useMemo(
    () =>
      [...paidPayments].sort(
        (a, b) =>
          new Date(b.date).getTime() -
          new Date(a.date).getTime(),
      )[0],
    [paidPayments],
  );

  const nextDue = useMemo(
    () =>
      [...pendingPayments].sort(
        (a, b) =>
          new Date(a.date).getTime() -
          new Date(b.date).getTime(),
      )[0],
    [pendingPayments],
  );

  // ---------------------------------------------------------------------------
  // Actions
  // ---------------------------------------------------------------------------

  function scrollToPayForm() {
    document
      .getElementById("make-payment")
      ?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
  }

  const visiblePayments = useMemo(() => {
    const filtered = payments.filter((payment) => {
      if (filter === "Paid") {
        return payment.status === "Paid";
      }

      if (filter === "Pending") {
        return payment.status === "Pending" || payment.status === "Submitted";
      }

      if (filter === "Overdue") {
        return payment.status === "Overdue";
      }

      return true;
    });

    return [...filtered].sort(
      (a, b) =>
        new Date(b.date).getTime() -
        new Date(a.date).getTime(),
    );
  }, [payments, filter]);

  const filterCounts: Record<PaymentFilter, number> = {
    All: payments.length,
    Paid: paidPayments.length,
    Pending: payments.filter((payment) => payment.status === "Pending" || payment.status === "Submitted").length,
    Overdue: overdueCount,
  };

  async function handleRefresh() {
    setRefreshing(true);

    try {
      await fetchPortalData(true);
    } finally {
      setRefreshing(false);
    }
  }

  function payRecord(id?: string) {
    if (id) setSelectedId(id);

    scrollToPayForm();
  }

  // ---------------------------------------------------------------------------
  // Payment form options
  // ---------------------------------------------------------------------------

  const pendingOptions: PayOption[] =
    pendingPayments.flatMap((payment) => {
      const id = getPaymentId(payment);

      if (!id) return [];

      const dueDate = getDueDate(payment);

      return [
        {
          id,
          isNew: payment.virtual,
          date: payment.virtual
            ? toDateString(dueDate ?? new Date())
            : payment.date,
          title: formatMonth(payment.date),
          dueText:
            payment.status === "Overdue"
              ? dueText(payment)
              : `Due ${formatDate(dueDate ?? undefined)}`,
          overdue: payment.status === "Overdue",
          amount: Number(payment.amount || 0),
        },
      ];
    });

  const payOptions: PayOption[] = (() => {
    if (pendingOptions.length > 0) {
      return pendingOptions;
    }

    const taken = new Set(
      payments.map((payment) => {
        const date =
          parseLocalDate(payment.date) ?? new Date(0);

        return `${date.getFullYear()}-${date.getMonth()}`;
      }),
    );

    const now = new Date();

    let month = new Date(
      now.getFullYear(),
      now.getMonth(),
      1,
    );
    const leaseStart = parseLocalDate(lease?.startDate ?? tenant?.moveInDate);
    if (leaseStart && month < new Date(leaseStart.getFullYear(), leaseStart.getMonth(), 1)) {
      month = new Date(leaseStart.getFullYear(), leaseStart.getMonth(), 1);
    }

    for (
      let index = 0;
      index < 12 &&
      taken.has(
        `${month.getFullYear()}-${month.getMonth()}`,
      );
      index++
    ) {
      month = new Date(
        month.getFullYear(),
        month.getMonth() + 1,
        1,
      );
    }

    while (leaseStart && new Date(month.getFullYear(), month.getMonth(), Math.min(31, Number(lease?.rentDueDay) || 5)) < leaseStart) {
      month = new Date(month.getFullYear(), month.getMonth() + 1, 1);
    }

    const date = toDateString(month);

    const pseudo: Payment = {
      ...(payments[0] ?? {}),
      date,
      amount: Number(
        tenant?.monthlyRent || lease?.monthlyRent || 0,
      ),
      status: "Pending",
      virtual: true,
      rentDueDay: lease?.rentDueDay ?? 5,
      receiptNo: "",
      tenantName: tenant?.name ?? "",
      propertyName: tenant?.propertyName ?? "",
      unit: tenant?.unit ?? "",
      paymentMethod: "",
    };

    const late = effectiveStatus(pseudo, lease?.startDate ?? tenant?.moveInDate) === "Overdue";

    return [
      {
        id: "new",
        isNew: true,
        date: toDateString(
          getDueDate(pseudo) ?? month,
        ),
        title: formatMonth(date),
        dueText: late
          ? dueText(pseudo)
          : `Due ${formatDate(
            getDueDate(pseudo) ?? undefined,
          )}`,
        overdue: late,
        amount: Number(
          tenant?.monthlyRent || lease?.monthlyRent || 0,
        ),
      },
    ];
  })();

  const initial = (
    tenant?.name?.charAt(0) || "T"
  ).toUpperCase();

  // ---------------------------------------------------------------------------
  // Shell
  // ---------------------------------------------------------------------------

  const shell = (content: ReactNode) => (
    <div className="min-h-screen bg-slate-50 text-slate-900 antialiased">
      <style>{`
        @keyframes pay-fill {
          from { transform: scaleX(0); }
          to { transform: scaleX(1); }
        }

        .pay-fill {
          transform-origin: left;
          animation: pay-fill 700ms cubic-bezier(.2,.8,.2,1) both;
        }

        @media (prefers-reduced-motion: reduce) {
          .pay-fill { animation: none; }
        }
      `}</style>

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-14 items-center gap-2.5 border-b border-slate-200 px-5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <Home className="h-4 w-4" />
          </span>

          <div className="leading-tight">
            <p className="text-sm font-semibold">RentalHub</p>
            <p className="text-xs text-slate-500">
              Tenant portal
            </p>
          </div>
        </div>

        <nav
          className="flex-1 space-y-0.5 p-3"
          aria-label="Tenant navigation"
        >
          {NAV_ITEMS.map((item) => {
            const active = isActive(pathname, item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${FOCUS} ${active
                    ? "bg-indigo-50 text-indigo-700"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
              >
                <item.icon
                  className={`h-4 w-4 ${active
                      ? "text-indigo-600"
                      : "text-slate-400"
                    }`}
                />

                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 border-t border-slate-200 p-4">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-900 text-sm font-semibold text-white">
            {initial}
          </span>

          <div className="min-w-0">
            <p className="truncate text-sm font-medium">
              {tenant?.name ?? "Tenant"}
            </p>

            <p className="truncate text-xs text-slate-500">
              {tenant?.unit
                ? `Unit ${tenant.unit}`
                : "Tenant"}
            </p>
          </div>
        </div>
      </aside>

      <div className="pb-24 lg:pb-10 lg:pl-60">
        {content}
      </div>

      {/* Mobile navigation */}
      <nav
        className="fixed inset-x-0 bottom-0 z-50 border-t border-slate-200 bg-white/95 backdrop-blur lg:hidden"
        style={{
          paddingBottom: "env(safe-area-inset-bottom)",
        }}
        aria-label="Tenant navigation"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {NAV_ITEMS.filter((item) => item.mobile).map(
            (item) => {
              const active = isActive(pathname, item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium ${FOCUS} ${active
                      ? "text-indigo-700"
                      : "text-slate-500"
                    }`}
                >
                  <item.icon className="h-5 w-5" />
                  {item.label}
                </Link>
              );
            },
          )}
        </div>
      </nav>
    </div>
  );

  // ---------------------------------------------------------------------------
  // Loading
  // ---------------------------------------------------------------------------

  if (loading && rawPayments.length === 0) {
    return shell(
      <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        <Skeleton className="h-8 w-48 rounded-md" />

        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-44 rounded-xl lg:col-span-2" />
          <Skeleton className="h-44 rounded-xl" />
        </div>

        <Skeleton className="h-96 rounded-xl" />
      </div>,
    );
  }

  // ---------------------------------------------------------------------------
  // Page UI
  // ---------------------------------------------------------------------------

  return shell(
    <>
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-6 lg:px-8">
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-1.5 text-sm"
        >
          <Link
            href="/tenant-dashboard"
            className={`text-slate-500 hover:text-slate-900 ${FOCUS}`}
          >
            Portal
          </Link>

          <ChevronRight className="h-3.5 w-3.5 text-slate-300" />

          <span className="font-medium text-slate-900">
            Payments
          </span>
        </nav>

        <button
          type="button"
          onClick={() => void handleRefresh()}
          disabled={refreshing}
          className={`ml-auto inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS}`}
        >
          <RefreshCw
            className={`h-4 w-4 ${refreshing ? "animate-spin" : ""
              }`}
          />

          Refresh
        </button>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Rent payments
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            {tenant?.propertyName
              ? `${tenant.propertyName}${tenant.unit
                ? `, unit ${tenant.unit}`
                : ""
              }`
              : "Track what you have paid and what is still due."}
          </p>
        </div>

        {actionSuccess && (
          <Alert
            tone="success"
            message={actionSuccess}
            onClose={() => setActionSuccess("")}
          />
        )}

        {overdueCount > 0 && (
          <div className="flex items-center gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <AlertCircle className="h-4 w-4 shrink-0" />

            You have {overdueCount} overdue{" "}
            {overdueCount === 1 ? "payment" : "payments"}.
            Please pay as soon as possible.
          </div>
        )}

        {/* Balance summary */}
        <section className="grid gap-4 lg:grid-cols-3">
          <div className={`${CARD} p-5 sm:p-6 lg:col-span-2`}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="mt-2 text-sm font-medium text-slate-700">
                  Monthly rent:{" "}
                  {formatCurrency(
                    Number(
                      tenant?.monthlyRent ||
                      lease?.monthlyRent ||
                      0,
                    ),
                  )}
                </p>

                <p className="mt-2 text-sm text-slate-500">
                  {pendingPayments.length > 0
                    ? `Unpaid rent across ${pendingPayments.length
                    } ${pendingPayments.length === 1
                      ? "month"
                      : "months"
                    }. Rent is due on day ${lease?.rentDueDay ?? 5
                    } of every month.`
                    : "You're all caught up. Nothing is due."}
                </p>

                {awaitingPayments.length > 0 && (
                  <p className="mt-3 inline-flex items-center gap-2 rounded-md border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-xs font-medium text-sky-800">
                    <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />

                    {formatCurrency(awaitingAmount)} submitted,
                    waiting for your landlord to confirm.
                  </p>
                )}

                {nextDue && (
                  <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3">
                    <Button
                      onClick={() =>
                        payRecord(getPaymentId(nextDue))
                      }
                      className="h-10 rounded-lg bg-indigo-600 px-4 font-medium text-white hover:bg-indigo-700"
                    >
                      <CreditCard />
                      Pay rent now
                    </Button>

                    <p className="text-sm text-slate-600">
                      Next:{" "}
                      <span className="font-medium text-slate-900">
                        {formatMonth(nextDue.date)}
                      </span>
                      ,{" "}
                      {formatCurrency(
                        Number(nextDue.amount || 0),
                      )}
                      ,{" "}
                      {nextDue.status === "Overdue" ? (
                        <span className="font-medium text-rose-600">
                          {dueText(nextDue)}
                        </span>
                      ) : (
                        <>
                          due{" "}
                          {formatDate(
                            getDueDate(nextDue) ?? undefined,
                          )}
                        </>
                      )}
                    </p>
                  </div>
                )}
              </div>

              {pendingPayments.length === 0 &&
                awaitingPayments.length === 0 && (
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Paid up
                  </span>
                )}
            </div>

            <div className="mt-6">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">
                  {formatCurrency(totalPaid)} paid of{" "}
                  {formatCurrency(totalBilled)}
                </span>

                <span className="tabular-nums text-slate-500">
                  {paidShare}%
                </span>
              </div>

              <div
                className="h-2 overflow-hidden rounded-full bg-slate-100"
                role="progressbar"
                aria-valuenow={paidShare}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Share of rent paid"
              >
                <div
                  className="pay-fill h-full rounded-full bg-indigo-600"
                  style={{ width: `${paidShare}%` }}
                />
              </div>

              <p className="mt-2 text-xs text-slate-500">
                {lastPaid
                  ? `Last payment of ${formatCurrency(
                    Number(lastPaid.amount || 0),
                  )} on ${formatDate(lastPaid.date)}.`
                  : "No payments recorded yet."}
              </p>
            </div>
          </div>

          {/* Stats */}
          <dl
            className={`${CARD} grid grid-cols-2 divide-slate-200 [&>*:nth-child(-n+2)]:border-b [&>*:nth-child(odd)]:border-r [&>*]:border-slate-200`}
          >
            <Stat
              label="Paid"
              value={formatCurrency(totalPaid)}
              hint={`${paidPayments.length} ${paidPayments.length === 1
                  ? "record"
                  : "records"
                }`}
            />

            <Stat
              label="Pending"
              value={String(pendingPayments.length)}
              hint={`${formatCurrency(outstanding)} due`}
              tone={
                pendingPayments.length > 0
                  ? "text-amber-600"
                  : undefined
              }
            />

            <Stat
              label="Overdue"
              value={String(overdueCount)}
              hint={
                overdueCount > 0
                  ? "Pay as soon as possible"
                  : "Nothing overdue"
              }
              tone={
                overdueCount > 0
                  ? "text-rose-600"
                  : undefined
              }
            />

            <Stat
              label="All records"
              value={String(payments.length)}
            />
          </dl>
        </section>

        {/* Pay rent */}
        <div
          id="make-payment"
          className="scroll-mt-20"
        >
          <TenantPaymentForm
            tenantId={tenant?.id || tenant?._id}
            tenantName={tenant?.name}
            propertyName={tenant?.propertyName}
            unit={tenant?.unit}
            options={payOptions}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onSuccess={(message) => {
              setActionSuccess(message);
              void fetchPortalData(true);
              window.scrollTo({
                top: 0,
                behavior: "smooth",
              });
            }}
          />
        </div>

        {/* Payment history */}
        <section className={CARD}>
          <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold tracking-tight">
                Payment history
              </h2>

              <p className="mt-0.5 text-sm text-slate-500">
                {tenant?.name
                  ? `Payments for ${tenant.name}`
                  : "Your rent payment records"}
              </p>
            </div>

            <div
              className="inline-flex rounded-lg bg-slate-100 p-1"
              role="tablist"
              aria-label="Filter payments"
            >
              {(
                ["All", "Paid", "Pending", "Overdue"] as PaymentFilter[]
              ).map((item) => (
                <button
                  key={item}
                  type="button"
                  role="tab"
                  aria-selected={filter === item}
                  onClick={() => setFilter(item)}
                  className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors sm:flex-none ${FOCUS} ${filter === item
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                    }`}
                >
                  {item}

                  <span className="text-xs tabular-nums text-slate-400">
                    {filterCounts[item]}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {visiblePayments.length > 0 ? (
            <>
              {/* Mobile payment list */}
              <ul className="divide-y divide-slate-100 md:hidden">
                {visiblePayments.map((payment) => {
                  const id = getPaymentId(payment);

                  return (
                    <li
                      key={
                        id ??
                        `${payment.receiptNo}-${payment.date}`
                      }
                      className="space-y-3 px-5 py-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">
                            {formatMonth(payment.date)}
                          </p>

                          <p className="mt-0.5 truncate text-xs text-slate-500">
                            {payment.status === "Paid" ||
                              payment.status === "Submitted"
                              ? `${payment.receiptNo ||
                              "Rent payment"
                              }, ${formatDate(payment.date)}`
                              : `${dueText(
                                payment,
                              )} (${formatDate(
                                getDueDate(payment) ??
                                undefined,
                              )})`}
                          </p>
                        </div>

                        <p className="shrink-0 text-sm font-semibold tabular-nums">
                          {formatCurrency(
                            Number(payment.amount || 0),
                          )}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <StatusBadge status={payment.status} />

                        <p className="truncate text-xs text-slate-500">
                          {payment.paymentMethod}
                          {payment.reference
                            ? ` (${payment.reference})`
                            : ""}
                        </p>
                      </div>

                      {(payment.status === "Pending" ||
                        payment.status === "Overdue") && (
                          <Button
                            onClick={() => payRecord(id)}
                            className="h-10 w-full rounded-lg bg-indigo-600 font-medium text-white hover:bg-indigo-700"
                          >
                            <CreditCard />
                            Pay now
                          </Button>
                        )}
                    </li>
                  );
                })}
              </ul>

              {/* Desktop payment table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-medium text-slate-500">
                    <tr>
                      <th className="py-2.5 pl-5 pr-3 font-medium">
                        Payment
                      </th>

                      <th className="px-3 py-2.5 font-medium">
                        Date
                      </th>

                      <th className="px-3 py-2.5 font-medium">
                        Method
                      </th>

                      <th className="px-3 py-2.5 text-right font-medium">
                        Amount
                      </th>

                      <th className="px-3 py-2.5 font-medium">
                        Status
                      </th>

                      <th className="py-2.5 pl-3 pr-5 text-right font-medium">
                        <span className="sr-only">
                          Action
                        </span>
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {visiblePayments.map((payment) => {
                      const id = getPaymentId(payment);

                      return (
                        <tr
                          key={
                            id ??
                            `${payment.receiptNo}-${payment.date}`
                          }
                          className="hover:bg-slate-50"
                        >
                          <td className="py-3.5 pl-5 pr-3">
                            <p className="font-medium">
                              {formatMonth(payment.date)}
                            </p>

                            <p className="text-xs text-slate-500">
                              {payment.receiptNo ||
                                "Rent payment"}

                              {payment.propertyName
                                ? `, ${payment.propertyName}`
                                : ""}

                              {payment.unit
                                ? ` ${payment.unit}`
                                : ""}
                            </p>
                          </td>

                          <td className="whitespace-nowrap px-3 py-3.5 text-slate-600">
                            {payment.status === "Paid" ||
                              payment.status === "Submitted" ? (
                              formatDate(payment.date)
                            ) : (
                              <>
                                <p>
                                  Due{" "}
                                  {formatDate(
                                    getDueDate(payment) ??
                                    undefined,
                                  )}
                                </p>

                                <p
                                  className={`text-xs ${payment.status === "Overdue"
                                      ? "font-medium text-rose-600"
                                      : "text-slate-400"
                                    }`}
                                >
                                  {dueText(payment)}
                                </p>
                              </>
                            )}
                          </td>

                          <td className="px-3 py-3.5">
                            <p className="text-slate-700">
                              {payment.paymentMethod}
                            </p>

                            {payment.reference && (
                              <p className="text-xs text-slate-400">
                                {payment.reference}
                              </p>
                            )}
                          </td>

                          <td className="px-3 py-3.5 text-right font-semibold tabular-nums">
                            {formatCurrency(
                              Number(payment.amount || 0),
                            )}
                          </td>

                          <td className="px-3 py-3.5">
                            <StatusBadge
                              status={payment.status}
                            />
                          </td>

                          <td className="py-3.5 pl-3 pr-5 text-right">
                            {payment.status === "Pending" ||
                              payment.status === "Overdue" ? (
                              <Button
                                size="sm"
                                onClick={() => payRecord(id)}
                                className="h-8 rounded-lg bg-indigo-600 px-3 text-xs font-medium text-white hover:bg-indigo-700"
                              >
                                Pay now
                              </Button>
                            ) : (
                              <span className="text-xs text-slate-300">
                                -
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center px-5 py-14 text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100">
                <ReceiptText className="h-5 w-5 text-slate-500" />
              </span>

              <h3 className="mt-3 text-sm font-semibold">
                {filter === "All"
                  ? "No payments yet"
                  : `No ${filter.toLowerCase()} payments`}
              </h3>

              <p className="mt-1 max-w-xs text-sm text-slate-500">
                {filter === "All"
                  ? "Payments you make will show up here."
                  : "Nothing matches this filter. Try viewing all payments."}
              </p>

              {filter !== "All" && (
                <button
                  type="button"
                  onClick={() => setFilter("All")}
                  className={`mt-4 cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 ${FOCUS}`}
                >
                  Show all payments
                </button>
              )}
            </div>
          )}
        </section>

        <p className="text-center text-xs text-slate-500">
          Something look wrong? Contact your landlord and share
          the receipt number from the payment.
        </p>
      </main>
    </>,
  );
}

// -----------------------------------------------------------------------------
// Default export
// -----------------------------------------------------------------------------

export default function PaymentsPage() {
  return (
    <Suspense fallback={null}>
      <PaymentsPageContent />
    </Suspense>
  );
}
