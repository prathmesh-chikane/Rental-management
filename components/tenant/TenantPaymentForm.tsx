"use client";

// ही फाइल Tenant ला भाडे भरण्यासाठी (Online UPI किंवा Cash) फॉर्म दाखवते.
// येथे भाड्याची रक्कम exact तपासली जाते आणि POST /rent-payments वर डेटा पाठवला जातो.

import { useState } from "react";
import { CheckCircle2, Loader2, UploadCloud, Wallet } from "lucide-react";
import { api } from "@/lib/api-client";
import { Button } from "@/components/ui/button";

export default function TenantPaymentForm({
  tenantName,
  tenantId,
  propertyName,
  unit,
  defaultAmount = 0,
  onSuccess,
}: {
  tenantName?: string;
  tenantId?: string;
  propertyName?: string;
  unit?: string;
  defaultAmount?: number;
  onSuccess?: () => void;
}) {
  const [mode, setMode] = useState<"online" | "cash">("online");
  const [amount, setAmount] = useState(defaultAmount ? String(defaultAmount) : "");
  const [notes, setNotes] = useState("");
  const [photoBase64, setPhotoBase64] = useState("");
  const [photoName, setPhotoName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setPhotoBase64(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess(false);
    if (defaultAmount > 0 && Number(amount) !== defaultAmount) {
      setError(`Payment amount must be exactly ₹${defaultAmount}.`);
      return;
    }
    if (mode === "online" && !notes.trim()) {
      setError("Please enter your online Transaction ID / Reference.");
      return;
    }
    if (mode === "online" && !photoBase64) {
      setError("Please upload your online payment screenshot/photo.");
      return;
    }
    setSubmitting(true);
    try {
      await api.post("/rent-payments", {
        tenantId,
        tenantName: tenantName || "Tenant",
        propertyName: propertyName || "Property",
        unit: unit || "Unit",
        amount: Number(amount),
        paymentMethod: mode === "online" ? "UPI" : "Cash",
        status: "Pending",
        reference: notes.trim() || undefined,
        receiptImage: mode === "online" ? photoBase64 : undefined,
        date: new Date().toISOString().split("T")[0],
      });
      setSuccess(true);
      setAmount("");
      setNotes("");
      setPhotoBase64("");
      setPhotoName("");
      onSuccess?.();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to submit payment");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Wallet className="h-5 w-5 text-violet-600" />
          <h2 className="text-base font-semibold text-slate-900">
            Submit Rent Payment
          </h2>
        </div>
        <div className="grid grid-cols-2 rounded-lg bg-slate-100 p-1 text-xs font-medium">
          <button
            type="button"
            onClick={() => setMode("online")}
            className={`rounded-md px-3 py-1 transition ${mode === "online"
              ? "bg-white text-slate-900 shadow-sm"
              : "text-slate-600"
              }`}
          >
            Online
          </button>
          <button
            type="button"
            onClick={() => setMode("cash")}
            className={`rounded-md px-3 py-1 transition ${mode === "cash"
              ? "bg-white text-slate-900 shadow-sm"
              : "text-slate-600"
              }`}
          >
            Cash
          </button>
        </div>
      </div>

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </p>
      )}
      {success && (
        <p className="flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
          <CheckCircle2 className="h-4 w-4" /> Payment submitted for Admin verification.
        </p>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <input
          required
          type="number"
          min={1}
          readOnly={defaultAmount > 0}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="Amount (₹)"
          className={`h-10 rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-violet-500 ${
            defaultAmount > 0 ? "bg-slate-50 text-slate-600 cursor-not-allowed" : ""
          }`}
        />
        <input
          required={mode === "online"}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={
            mode === "online"
              ? "Transaction ID / UTR (Required)"
              : "Month / Note (e.g. Dec Rent)"
          }
          className="h-10 rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-violet-500"
        />
      </div>

      {mode === "online" && (
        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-xs font-medium text-slate-600 hover:border-violet-400 hover:bg-violet-50/40">
          <UploadCloud className="h-4 w-4 text-violet-600" />
          <span>
            {photoName ? `Selected: ${photoName}` : "Upload Payment Screenshot / Photo"}
          </span>
          <input
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />
        </label>
      )}

      <Button
        type="submit"
        disabled={submitting}
        className="w-full bg-violet-600 text-white hover:bg-violet-700 sm:w-auto"
      >
        {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
        Submit {mode === "online" ? "Online" : "Cash"} Payment
      </Button>
    </form>
  );
}
