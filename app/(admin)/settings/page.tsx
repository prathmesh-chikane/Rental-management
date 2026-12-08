"use client";

// SETTINGS PAGE
// Tab 1: Company profile  -> GET / PATCH /settings
// Tab 2: Security         -> POST /auth/change-password

import { useEffect, useState, type BaseSyntheticEvent, type ComponentType, type ReactNode } from "react";
import { useForm, useWatch, type UseFormRegisterReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AlertCircle, Building2, CheckCircle2, Eye, EyeOff, Loader2, Lock, Save, LogOut } from "lucide-react";
import { api } from "@/lib/api-client";
import { Button } from "@/components/ui/button";

type IconType = ComponentType<{ className?: string }>;
type SettingsSource = "server" | "browser";
type TabKey = "company" | "security";

// ---------------------------------------------------------------------------
// 1. VALIDATION RULES
// ---------------------------------------------------------------------------

// Optional field: empty is OK, otherwise it must match the pattern
function optionalPattern(pattern: RegExp, message: string) {
  return z.string().trim().refine((value) => value === "" || pattern.test(value), message);
}

const companySchema = z.object({
  companyName: z.string().trim().min(2, "Company / landlord name is required"),
  contactEmail: z
    .string()
    .trim()
    .min(1, "Official email is required")
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Enter a valid email address"),
  contactPhone: optionalPattern(/^\+?[\d\s-]{8,18}$/, "Enter a valid phone number"),
  address: z.string().trim(),
  gstin: optionalPattern(/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, "GSTIN must be 15 characters"),
  pan: optionalPattern(/^[A-Z]{5}\d{4}[A-Z]$/, "PAN must look like AABCA1234F"),
});

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    newPassword: z
      .string()
      .min(8, "Use at least 8 characters")
      .regex(/[a-z]/, "Add a lowercase letter")
      .regex(/[A-Z]/, "Add an uppercase letter")
      .regex(/\d/, "Add a number"),
    confirmPassword: z.string().min(1, "Confirm your new password"),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  })
  .refine((v) => v.newPassword !== v.currentPassword, {
    message: "New password must be different from the current one",
    path: ["newPassword"],
  });

type CompanyValues = z.infer<typeof companySchema>;
type PasswordValues = z.infer<typeof passwordSchema>;

// ---------------------------------------------------------------------------
// 2. LOAD / SAVE COMPANY DATA
// ---------------------------------------------------------------------------

const EMPTY_COMPANY: CompanyValues = {
  companyName: "",
  contactEmail: "",
  contactPhone: "",
  address: "",
  gstin: "",
  pan: "",
};

const STORAGE_KEY = "rental-settings";

// Return the value if it is an object, otherwise an empty object
function toObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

// Take { company: {...} } and fill a complete company form (missing fields stay "")
function mergeCompany(raw: unknown): CompanyValues {
  const company = toObject(toObject(raw).company);
  const result = { ...EMPTY_COMPANY };

  for (const key of Object.keys(EMPTY_COMPANY) as (keyof CompanyValues)[]) {
    if (company[key] != null) result[key] = String(company[key]);
  }
  return result;
}

function readLocalSettings(): unknown {
  try {
    const text = window.localStorage.getItem(STORAGE_KEY);
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

function writeLocalCompany(values: CompanyValues) {
  try {
    const saved = { ...toObject(readLocalSettings()), company: values };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
  } catch {
    // Storage unavailable
  }
}

// Try the server first. If it fails, use the browser copy.
async function loadCompany(): Promise<{ data: CompanyValues; source: SettingsSource }> {
  try {
    const response = await api.get<Record<string, unknown> | { data?: Record<string, unknown> }>("/settings");
    const raw = response && "data" in response && response.data ? response.data : response;
    return { data: mergeCompany(raw), source: "server" };
  } catch {
    return { data: mergeCompany(readLocalSettings()), source: "browser" };
  }
}

function toUpperCase(event: { target: { value: string } }) {
  event.target.value = event.target.value.toUpperCase();
}

// ---------------------------------------------------------------------------
// 3. SMALL UI PIECES
// ---------------------------------------------------------------------------

// Input style: red border on error, normal border otherwise
function inputClass(hasError: boolean) {
  const base =
    "mt-1.5 h-10 w-full rounded-lg border bg-white px-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:ring-2";
  const color = hasError
    ? "border-rose-300 focus:border-rose-500 focus:ring-rose-100"
    : "border-slate-300 focus:border-indigo-500 focus:ring-indigo-100";
  return `${base} ${color}`;
}

// Label + input + error (or hint) below it
function Field(props: {
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={props.className}>
      <label className="block text-xs font-semibold text-slate-700">
        {props.label}
        {props.required && <span className="ml-0.5 text-rose-500">*</span>}
        {props.children}
      </label>

      {props.error ? (
        <p className="mt-1 flex items-center gap-1 text-xs text-rose-600">
          <AlertCircle className="h-3 w-3 shrink-0" />
          {props.error}
        </p>
      ) : (
        props.hint && <p className="mt-1 text-xs text-slate-500">{props.hint}</p>
      )}
    </div>
  );
}

// White card used by both forms: header, fields, footer with Reset + Save
function SectionCard(props: {
  icon: IconType;
  title: string;
  description: string;
  isDirty: boolean;
  isSaving: boolean;
  onReset: () => void;
  onSubmit: (event?: BaseSyntheticEvent) => Promise<void>;
  saveLabel: string;
  children: ReactNode;
}) {
  const Icon = props.icon;

  return (
    <form onSubmit={props.onSubmit} noValidate className="rounded-xl border border-slate-200 bg-white shadow-xs">
      <div className="flex items-start gap-3 border-b border-slate-100 px-5 py-4">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50">
          <Icon className="h-4 w-4 text-indigo-600" />
        </span>
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-900">{props.title}</h2>
          <p className="mt-0.5 text-xs text-slate-500">{props.description}</p>
        </div>
      </div>

      <div className="space-y-5 p-5">{props.children}</div>

      <div className="flex items-center justify-between gap-3 rounded-b-xl border-t border-slate-100 bg-slate-50/70 px-5 py-3">
        {props.isDirty ? (
          <p className="flex items-center gap-1.5 text-xs font-medium text-amber-700">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            Unsaved changes
          </p>
        ) : (
          <p className="text-xs text-slate-500">All changes saved</p>
        )}

        <div className="flex items-center gap-2">
          <Button
            type="submit"
            size="sm"
            disabled={!props.isDirty || props.isSaving}
            className="gap-1.5 bg-slate-900 text-white hover:bg-slate-700"
          >
            {props.isSaving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            {props.isSaving ? "Saving..." : props.saveLabel}
          </Button>
        </div>
      </div>
    </form>
  );
}

// Password score 0-4: length, small+capital, number, special char or 12+ long
function getPasswordStrength(password: string) {
  let score = 0;
  if (password.length >= 8) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password) || password.length >= 12) score++;

  const levels = [
    { label: "Too weak", color: "bg-rose-500" },
    { label: "Weak", color: "bg-rose-500" },
    { label: "Fair", color: "bg-amber-500" },
    { label: "Good", color: "bg-emerald-500" },
    { label: "Strong", color: "bg-emerald-600" },
  ];

  return { score, ...levels[password ? score : 0] };
}

// Password box with show / hide (eye) button
function PasswordInput(props: {
  registration: UseFormRegisterReturn;
  hasError: boolean;
  autoComplete: string;
  placeholder: string;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <input
        {...props.registration}
        type={visible ? "text" : "password"}
        autoComplete={props.autoComplete}
        placeholder={props.placeholder}
        className={`${inputClass(props.hasError)} pr-10`}
      />
      <button
        type="button"
        onClick={() => setVisible((value) => !value)}
        aria-label={visible ? "Hide password" : "Show password"}
        className="absolute right-2 top-1/2 mt-0.5 -translate-y-1/2 cursor-pointer rounded p-1 text-slate-400 hover:text-slate-700"
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

// Grey boxes shown while loading
function LoadingSkeleton() {
  return (
    <div className="animate-pulse rounded-xl border border-slate-200 bg-white p-5">
      <div className="h-4 w-40 rounded bg-slate-200" />
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {[0, 1, 2, 3].map((j) => (
          <div key={j} className="h-10 rounded-lg bg-slate-100" />
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. COMPANY FORM
// ---------------------------------------------------------------------------

function CompanyForm(props: { initial: CompanyValues; onSave: (values: CompanyValues) => Promise<void> }) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<CompanyValues>({
    resolver: zodResolver(companySchema),
    defaultValues: props.initial,
  });

  // Runs only if validation passes
  const submit = handleSubmit(async (values) => {
    await props.onSave(values);
    reset(values); // saved values become the new starting point
  });

  return (
    <SectionCard
      icon={Building2}
      title="Organization details"
      description="Shown on rent receipts, invoices and lease agreements"
      isDirty={isDirty}
      isSaving={isSubmitting}
      onReset={() => reset(props.initial)}
      onSubmit={submit}
      saveLabel="Save changes"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Company / landlord legal name" required error={errors.companyName?.message} className="sm:col-span-2">
          <input
            {...register("companyName")}
            className={inputClass(!!errors.companyName)}
            placeholder="Legal name as on documents"
          />
        </Field>

        <Field label="Official email" required error={errors.contactEmail?.message}>
          <input
            {...register("contactEmail")}
            type="email"
            className={inputClass(!!errors.contactEmail)}
            placeholder="name@company.com"
          />
        </Field>

        <Field label="Contact phone" error={errors.contactPhone?.message}>
          <input
            {...register("contactPhone")}
            className={inputClass(!!errors.contactPhone)}
            placeholder="+91 98765 43210"
          />
        </Field>

        <Field label="Registered office address" error={errors.address?.message} className="sm:col-span-2">
          <input
            {...register("address")}
            className={inputClass(!!errors.address)}
            placeholder="Building, area, city, state, PIN"
          />
        </Field>

        <Field label="GSTIN (optional)" error={errors.gstin?.message} hint="15 characters">
          <input
            {...register("gstin", { onChange: toUpperCase })}
            maxLength={15}
            className={`${inputClass(!!errors.gstin)} font-mono uppercase tracking-wide`}
            placeholder="27AABCA1234F1Z8"
          />
        </Field>

        <Field label="PAN" error={errors.pan?.message} hint="10 characters">
          <input
            {...register("pan", { onChange: toUpperCase })}
            maxLength={10}
            className={`${inputClass(!!errors.pan)} font-mono uppercase tracking-wide`}
            placeholder="AABCA1234F"
          />
        </Field>
      </div>
    </SectionCard>
  );
}

// ---------------------------------------------------------------------------
// 5. PASSWORD FORM
// ---------------------------------------------------------------------------

function PasswordForm(props: { onChangePassword: (values: PasswordValues) => Promise<void> }) {
  const [serverError, setServerError] = useState("");
  const [email, setEmail] = useState("");

  // Read the logged-in user's email from localStorage
  useEffect(() => {
    try {
      const storedUser = localStorage.getItem("user");
      if (!storedUser) return;

      const user = JSON.parse(storedUser) as { email?: string };
      setEmail(typeof user.email === "string" ? user.email : "");
    } catch {
      setEmail("");
    }
  }, []);

  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });

  // Runs only if validation passes
  const submit = handleSubmit(async (values) => {
    setServerError("");

    try {
      await props.onChangePassword(values);
      reset(); // success: clear the boxes
    } catch (error) {
      const message = error instanceof Error && error.message ? error.message : "Could not update password";
      setServerError(message);
    }
  });

  // Live value of the new password, for the strength bars
  const newPassword = useWatch({ control, name: "newPassword", defaultValue: "" });
  const strength = getPasswordStrength(newPassword);

  return (
    <SectionCard
      icon={Lock}
      title="Security"
      description="Manage your account email and password"
      isDirty={isDirty}
      isSaving={isSubmitting}
      onReset={() => {
        setServerError("");
        reset();
      }}
      onSubmit={submit}
      saveLabel="Update password"
    >
      {serverError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {serverError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:max-w-md">
        <Field label="Email address" hint="Your registered account email">
          <input
            type="email"
            value={email}
            readOnly
            placeholder="Email not available"
            className={`${inputClass(false)} bg-slate-50 text-slate-500 cursor-not-allowed`}
          />
        </Field>

        <Field label="Current password" required error={errors.currentPassword?.message}>
          <PasswordInput
            registration={register("currentPassword")}
            hasError={!!errors.currentPassword}
            autoComplete="current-password"
            placeholder="Enter current password"
          />
        </Field>

        <Field label="New password" required error={errors.newPassword?.message}>
          <PasswordInput
            registration={register("newPassword")}
            hasError={!!errors.newPassword}
            autoComplete="new-password"
            placeholder="At least 8 characters"
          />
        </Field>

        {/* Strength bars */}
        <div className="-mt-2">
          <div className="flex gap-1">
            {[1, 2, 3, 4].map((step) => (
              <span
                key={step}
                className={`h-1.5 flex-1 rounded-full transition-colors ${step <= strength.score ? strength.color : "bg-slate-200"
                  }`}
              />
            ))}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {newPassword ? `Strength: ${strength.label}` : "Use capital + small letters and a number"}
          </p>
        </div>

        <Field label="Confirm new password" required error={errors.confirmPassword?.message}>
          <PasswordInput
            registration={register("confirmPassword")}
            hasError={!!errors.confirmPassword}
            autoComplete="new-password"
            placeholder="Re-enter new password"
          />
        </Field>
      </div>
    </SectionCard>
  );
}

// ---------------------------------------------------------------------------
// 6. SETTINGS PAGE
// ---------------------------------------------------------------------------

const TABS: { key: TabKey; label: string; icon: IconType }[] = [
  { key: "company", label: "Company profile", icon: Building2 },
  { key: "security", label: "Security", icon: Lock },
];

export default function SettingsPage() {
  const [company, setCompany] = useState<CompanyValues | null>(null); // null = loading
  const [source, setSource] = useState<SettingsSource>("server");
  const [tab, setTab] = useState<TabKey>("company");
  const [toast, setToast] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  // Load company data once
  useEffect(() => {
    let cancelled = false;

    loadCompany().then((result) => {
      if (cancelled) return;
      setCompany(result.data);
      setSource(result.source);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  // Hide the toast after 3 seconds
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Save to the server. If that fails, save in the browser.
  async function saveCompanySection(values: CompanyValues) {
    let savedTo: SettingsSource = "server";

    try {
      await api.patch("/settings", { company: { ...values } });
    } catch {
      savedTo = "browser";
      writeLocalCompany(values);
    }

    setCompany(values);
    setSource(savedTo);
    setToast(
      savedTo === "server"
        ? { kind: "success", text: "Settings saved" }
        : { kind: "error", text: "Saved in this browser only" },
    );
  }

  async function changePassword(values: PasswordValues) {
    const savedUser = JSON.parse(localStorage.getItem("user") || "{}");

    await api.post("/auth/change-password", {
      userId: savedUser.id,
      email: savedUser.email,
      currentPassword: values.currentPassword,
      newPassword: values.newPassword,
    });

    setToast({ kind: "success", text: "Password updated" });
  }
  function handleLogout() {
    // Clear authentication data
    localStorage.removeItem("token");
    localStorage.removeItem("user");

    // Redirect to login page
    window.location.href = "/login";
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 pb-20 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-widest text-indigo-600">
            Account
          </p>

          <p className="mt-1 text-sm text-slate-500">
            Company profile and password
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={handleLogout}
          className="gap-2 border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
        >
          <LogOut className="h-4 w-4" />
          Logout
        </Button>
      </header>

      {/* Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed right-4 top-4 z-50 flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium text-white shadow-xl ${toast.kind === "success" ? "bg-slate-900" : "bg-rose-700"
            }`}
        >
          {toast.kind === "success" ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          ) : (
            <AlertCircle className="h-4 w-4" />
          )}
          {toast.text}
        </div>
      )}

      {/* Warning when data is only in the browser */}
      {company && source === "browser" && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>Server var /settings nasel tar changes fakt ya browser madhe save hotil.</p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        {/* Tab buttons */}
        <nav aria-label="Settings sections" className="lg:sticky lg:top-4 lg:self-start">
          <div className="flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xs lg:flex-col lg:overflow-visible">
            {TABS.map((item) => {
              const isActive = item.key === tab;
              const TabIcon = item.icon;

              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setTab(item.key)}
                  aria-current={isActive ? "page" : undefined}
                  className={`flex shrink-0 cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${isActive ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                    }`}
                >
                  <TabIcon className={`h-4 w-4 ${isActive ? "text-indigo-600" : "text-slate-400"}`} />
                  {item.label}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Forms: both stay on the page, the other tab is only hidden */}
        <div className="min-w-0">
          {!company ? (
            <LoadingSkeleton />
          ) : (
            <>
              <div className={tab === "company" ? "space-y-6" : "hidden"}>
                <CompanyForm initial={company} onSave={saveCompanySection} />
              </div>
              <div className={tab === "security" ? "space-y-6" : "hidden"}>
                <PasswordForm onChangePassword={changePassword} />
              </div>
            </>
          )}
        </div>
      </div>
          <Button
          type="button"
          variant="outline"
          onClick={handleLogout}
          className="gap-2 border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
        >
          <LogOut className="h-4 w-4" />
          Logout
        </Button>
    </div>
  );
}
