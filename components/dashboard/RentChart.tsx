"use client";

// =============================================================================
// components/dashboard/RentChart.tsx
//
// Revenue & Rent Analytics chart — REAL backend data (mock data nahi).
//
// Data kuthun yete:
//   GET /rent-payments  -> Target (sagle payments) vs Collected (status "Paid")
//   GET /expenses       -> Operating expenses (mahinyapramane + category split)
//
// 3 views:
//   1. Target vs Collected   — bar chart
//   2. Net Cash Flow         — inflow bars + expense bars + net profit area
//   3. Expense Split         — category pramane progress bars (% khara hishob)
//
// Vaparnyasathi: <RentChart />  (junya sarkhach — props lagat nahit)
// Optional: <RentChart months={12} />
// =============================================================================

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertCircle,
  CheckCircle2,
  Layers,
  Loader2,
  PieChart,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import { api } from "@/lib/api-client";

// =============================================================================
// 1. TYPES
// =============================================================================

type ChartView = "collection" | "cashflow" | "expenses";

type RentPaymentRecord = {
  amount?: number | string;
  date?: string;
  createdAt?: string;
  status?: string; // "Paid" | "Pending" | "Overdue"
};

type ExpenseRecord = {
  amount?: number | string;
  date?: string;
  category?: string;
};

// Chart sathi eka mahinyacha data
type MonthRow = {
  key: string; // "2026-12"
  month: string; // "Dec"
  expected: number;
  paid: number;
  expenses: number;
  net: number;
};

type CategoryRow = {
  name: string;
  amount: number;
  percentage: number;
  color: string;
};

// Server kadhi array deto, kadhi { data: [...] }
type ListResponse<T> = T[] | { data?: T[] };

// =============================================================================
// 2. HELPERS
// =============================================================================

function toList<T>(response: ListResponse<T> | null | undefined): T[] {
  if (Array.isArray(response)) return response;
  return response?.data ?? [];
}

function monthKeyOf(value?: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function formatINR(value: number): string {
  return `₹${Math.round(value).toLocaleString("en-IN")}`;
}

// Y-axis sathi chhote labels: ₹15k, ₹1.2L
function formatAxis(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 100000) return `₹${(value / 100000).toFixed(1).replace(/\.0$/, "")}L`;
  if (abs >= 1000) return `₹${Math.round(value / 1000)}k`;
  return `₹${value}`;
}

// Category sathi rang (kram-ne)
const CATEGORY_COLORS = [
  "#10b981",
  "#0ea5e9",
  "#f59e0b",
  "#8b5cf6",
  "#f43f5e",
  "#14b8a6",
  "#64748b",
];

const VIEWS: Array<{
  key: ChartView;
  label: string;
  short: string;
  icon: typeof TrendingUp;
  iconClass: string;
}> = [
    { key: "collection", label: "Target vs Collected", short: "Collection", icon: TrendingUp, iconClass: "text-emerald-600" },
    { key: "cashflow", label: "Net Cash Flow", short: "Cash flow", icon: Layers, iconClass: "text-sky-600" },
    { key: "expenses", label: "Expense Split", short: "Expenses", icon: PieChart, iconClass: "text-amber-600" },
  ];

// =============================================================================
// 3. COMPONENT
// =============================================================================

export default function RentChart({ months = 6 }: { months?: number }) {
  const [activeView, setActiveView] = useState<ChartView>("collection");
  const [rows, setRows] = useState<MonthRow[]>([]);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [periodLabel, setPeriodLabel] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // ---------------------------------------------------------------------------
  // Data load — rent payments aani expenses ekdach
  // ---------------------------------------------------------------------------
  const loadData = useCallback(async () => {
    setError("");

    const [paymentsRes, expensesRes] = await Promise.allSettled([
      api.get<ListResponse<RentPaymentRecord>>("/rent-payments"),
      api.get<ListResponse<ExpenseRecord>>("/expenses"),
    ]);

    if (paymentsRes.status === "rejected" && expensesRes.status === "rejected") {
      setError("Could not load revenue data.");
      setLoading(false);
      return;
    }

    const payments = paymentsRes.status === "fulfilled" ? toList(paymentsRes.value) : [];
    const expenses = expensesRes.status === "fulfilled" ? toList(expensesRes.value) : [];

    // Shevtche N mahine (chalu mahina dharun) — data nasel tar 0 dakhavto
    const now = new Date();
    const monthList: MonthRow[] = Array.from({ length: months }, (_, index) => {
      const date = new Date(now.getFullYear(), now.getMonth() - (months - 1 - index), 1);
      return {
        key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`,
        month: date.toLocaleDateString("en-IN", { month: "short" }),
        expected: 0,
        paid: 0,
        expenses: 0,
        net: 0,
      };
    });
    const byKey = new Map(monthList.map((row) => [row.key, row]));

    // Rent: sagle = target, "Paid" = collected
    for (const payment of payments) {
      const row = byKey.get(monthKeyOf(payment.date ?? payment.createdAt) ?? "");
      if (!row) continue;
      const amount = Number(payment.amount) || 0;
      row.expected += amount;
      if (String(payment.status).toLowerCase() === "paid") row.paid += amount;
    }

    // Expenses: mahinyapramane + category pramane (fakt ya period madhle)
    const categoryTotals = new Map<string, number>();
    for (const expense of expenses) {
      const row = byKey.get(monthKeyOf(expense.date) ?? "");
      if (!row) continue;
      const amount = Number(expense.amount) || 0;
      row.expenses += amount;
      const name = expense.category?.trim() || "Other";
      categoryTotals.set(name, (categoryTotals.get(name) ?? 0) + amount);
    }

    for (const row of monthList) row.net = row.paid - row.expenses;

    const expenseTotal = [...categoryTotals.values()].reduce((sum, value) => sum + value, 0);
    const categoryRows: CategoryRow[] = [...categoryTotals.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([name, amount], index) => ({
        name,
        amount,
        percentage: expenseTotal > 0 ? Math.round((amount / expenseTotal) * 1000) / 10 : 0,
        color: CATEGORY_COLORS[index % CATEGORY_COLORS.length],
      }));

    const first = new Date(now.getFullYear(), now.getMonth() - (months - 1), 1);
    const fmt = (d: Date) => d.toLocaleDateString("en-IN", { month: "short", year: "numeric" });

    setRows(monthList);
    setCategories(categoryRows);
    setPeriodLabel(`${fmt(first)} – ${fmt(now)}`);
    setLoading(false);
  }, [months]);

  useEffect(() => {
    // setTimeout -> effect madhe thet setState nahi (ESLint warning nahi)
    const timer = window.setTimeout(() => void loadData(), 0);
    return () => window.clearTimeout(timer);
  }, [loadData]);

  // ---------------------------------------------------------------------------
  // Summary numbers
  // ---------------------------------------------------------------------------
  const totals = useMemo(() => {
    const expected = rows.reduce((sum, row) => sum + row.expected, 0);
    const paid = rows.reduce((sum, row) => sum + row.paid, 0);
    const expenses = rows.reduce((sum, row) => sum + row.expenses, 0);
    // Divide by zero nako — target 0 asel tar 0%
    const rate = expected > 0 ? ((paid / expected) * 100).toFixed(1) : "0.0";
    return { expected, paid, expenses, net: paid - expenses, rate };
  }, [rows]);

  const hasRentData = rows.some((row) => row.expected > 0 || row.expenses > 0);

  // ---------------------------------------------------------------------------
  // LOADING / ERROR
  // ---------------------------------------------------------------------------
  if (loading) {
    return (
      <div className="flex h-[26rem] w-full items-center justify-center rounded-xl bg-slate-50/60">
        <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-[26rem] w-full flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-rose-200 bg-rose-50/40 text-center">
        <AlertCircle className="h-7 w-7 text-rose-500" />
        <p className="text-sm font-semibold text-slate-800">{error}</p>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            void loadData();
          }}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Try again
        </button>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // RENDER
  // ---------------------------------------------------------------------------
  return (
    <div className="w-full space-y-4">
      {/* Control bar: view switcher + efficiency */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div
          className="inline-flex max-w-full overflow-x-auto rounded-xl bg-slate-100/90 p-1 text-xs font-semibold text-slate-600 [scrollbar-width:none]"
          role="tablist"
          aria-label="Chart view"
        >
          {VIEWS.map((view) => {
            const active = activeView === view.key;
            return (
              <button
                key={view.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveView(view.key)}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 transition-all ${active ? "bg-white font-bold text-emerald-800 shadow-xs" : "hover:text-slate-900"
                  }`}
              >
                <view.icon className={`h-3.5 w-3.5 ${view.iconClass}`} />
                <span className="sm:hidden">{view.short}</span>
                <span className="hidden sm:inline">{view.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {periodLabel && (
            <span className="hidden text-xs font-medium text-slate-400 md:inline">{periodLabel}</span>
          )}
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            {totals.rate}% collected
          </span>
        </div>
      </div>

      {/* Chart / expense split */}
      {activeView !== "expenses" ? (
        hasRentData ? (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={rows}
                barGap={6}
                barCategoryGap="22%"
                margin={{ top: 12, right: 12, bottom: 0, left: -6 }}
              >
                <CartesianGrid vertical={false} stroke="#f1f5f9" strokeDasharray="3 3" />

                <XAxis
                  dataKey="month"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#64748b", fontSize: 12, fontWeight: 600 }}
                  dy={8}
                />

                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#64748b", fontSize: 11 }}
                  tickFormatter={(value: number) => formatAxis(value)}
                  width={56}
                />

                <Tooltip
                  cursor={{ fill: "rgba(241, 245, 249, 0.7)" }}
                  formatter={(value, name) => [formatINR(Number(value)), name]}
                  contentStyle={{
                    borderRadius: "14px",
                    border: "1px solid #e2e8f0",
                    backgroundColor: "#ffffff",
                    boxShadow: "0 12px 28px -6px rgba(15, 23, 42, 0.12)",
                    fontSize: "12px",
                    padding: "12px 16px",
                    fontWeight: 500,
                  }}
                />

                <Legend
                  iconType="circle"
                  iconSize={8}
                  wrapperStyle={{ paddingTop: 18, fontSize: "12px", fontWeight: 600 }}
                />

                {activeView === "collection" && (
                  <>
                    <Bar dataKey="expected" fill="#e2e8f0" name="Target Rent" radius={[6, 6, 0, 0]} maxBarSize={40} />
                    <Bar dataKey="paid" fill="#10b981" name="Collected Rent" radius={[6, 6, 0, 0]} maxBarSize={40} />
                  </>
                )}

                {activeView === "cashflow" && (
                  <>
                    <Bar dataKey="paid" fill="#10b981" name="Gross Inflow" radius={[6, 6, 0, 0]} maxBarSize={36} />
                    <Bar dataKey="expenses" fill="#f59e0b" name="Expenses" radius={[6, 6, 0, 0]} maxBarSize={36} />
                    {/* Ekach series: area + line + dots (legend madhe ekdach yeto) */}
                    <Area
                      type="monotone"
                      dataKey="net"
                      name="Net Operating Profit"
                      stroke="#0369a1"
                      strokeWidth={2.5}
                      fill="#e0f2fe"
                      fillOpacity={0.45}
                      dot={{ r: 4, fill: "#0284c7", strokeWidth: 0 }}
                      activeDot={{ r: 5 }}
                    />
                  </>
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="flex h-72 w-full flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 text-center">
            <TrendingUp className="h-8 w-8 text-slate-300" />
            <p className="mt-2 text-sm font-semibold text-slate-700">No rent data yet</p>
            <p className="mt-0.5 max-w-xs text-xs text-slate-500">
              Generate monthly rent and record payments to see this chart.
            </p>
          </div>
        )
      ) : categories.length > 0 ? (
        <div className="h-72 w-full space-y-3.5 overflow-y-auto py-1 pr-1">
          <p className="text-xs font-medium text-slate-500">
            Operating expenses by category{periodLabel ? ` · ${periodLabel}` : ""}
          </p>
          {categories.map((category) => (
            <div key={category.name} className="space-y-1.5">
              <div className="flex items-center justify-between gap-3 text-xs font-semibold">
                <span className="flex min-w-0 items-center gap-2 text-slate-700">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: category.color }} />
                  <span className="truncate">{category.name}</span>
                </span>
                <span className="shrink-0 text-slate-900">
                  {formatINR(category.amount)}{" "}
                  <span className="font-normal text-slate-400">({category.percentage}%)</span>
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${category.percentage}%`, backgroundColor: category.color }}
                />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex h-72 w-full flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 text-center">
          <PieChart className="h-8 w-8 text-slate-300" />
          <p className="mt-2 text-sm font-semibold text-slate-700">No expenses in this period</p>
          <p className="mt-0.5 max-w-xs text-xs text-slate-500">Expenses you add will be split by category here.</p>
        </div>
      )}

      {/* Summary */}
      <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50/80 p-3 text-center text-xs sm:grid-cols-4">
        <div>
          <span className="text-slate-500">Total Expected</span>
          <p className="mt-0.5 font-bold tabular-nums text-slate-900">{formatINR(totals.expected)}</p>
        </div>
        <div>
          <span className="text-slate-500">Total Collected</span>
          <p className="mt-0.5 font-bold tabular-nums text-emerald-700">{formatINR(totals.paid)}</p>
        </div>
        <div>
          <span className="text-slate-500">Operating Expenses</span>
          <p className="mt-0.5 font-bold tabular-nums text-amber-700">{formatINR(totals.expenses)}</p>
        </div>
        <div>
          <span className="text-slate-500">Net Operating Profit</span>
          <p className={`mt-0.5 font-bold tabular-nums ${totals.net < 0 ? "text-rose-600" : "text-sky-700"}`}>
            {formatINR(totals.net)}
          </p>
        </div>
      </div>
    </div>
  );
}