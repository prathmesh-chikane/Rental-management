"use client";
// हे Next.js App Router पेज आहे: संबंधित URL वर UI दाखवते आणि API मधून डेटा आणते.

// =============================================================================
// app/(admin)/reports/page.tsx — REPORTS (SaaS dashboard design)
//
// Ha page kay karto:
//  1. /properties kadun properties, units, occupancy aani rent load karto
//  2. /rent-payments kadun Paid payments gheto aani Revenue chart banavto:
//       - This month          -> DAY-WISE bars
//       - This quarter        -> MONTH-WISE bars (3)
//       - This financial year -> MONTH-WISE bars (Apr te Mar)
//  3. KPI cards, collection progress, occupancy donut, rent share donut,
//     property performance table (total row sahit)
//  4. /expenses kadun Paid expenses gheto: Expenses KPI, Net income, red bars,
//     Expense breakdown (category-wise) aani property-wise expenses
//  5. Print aani Export CSV (Excel madhe ughadto)
//
// Charts plain SVG/CSS ne kadhle aahet, koni chart library lagat nahi.
// Revenue chart madhe Bar / Line (smooth area) toggle aahe.
// Sarva paise RUPEES madhe aahet (Properties page sarkhe).
// =============================================================================

import { useCallback, useEffect, useMemo, useState, type ComponentType, type ReactNode } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowUpRight,
  BarChart3,
  Building2,
  Download,
  Home,
  IndianRupee,
  Loader2,
  PieChart as PieChartIcon,
  Printer,
  RefreshCw,
  TrendingUp,
  Trophy,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";
import {
  calculateTotals,
  cleanProperty,
  formatRent,
  getId,
  getOccupancyPercent,
  type Property,
} from "../properties/property-utils";

// =============================================================================
// 1. TYPES + CONSTANTS
// =============================================================================

// Chart madhli ek bar-jodi (ek divas kinva ek mahina)
type TrendRow = {
  key: string; // "2026-12-05" (divas) kinva "2026-12" (mahina)
  label: string; // x-axis var: "5" kinva "Dec"
  title: string; // hover var: "5 Dec 2026" kinva "Dec 2026"
  revenue: number;
  expenses: number;
};
type ExpenseSlice = { category: string; amount: number };
type PropertyMoney = { propertyId: string; collected: number; expenses: number };

type Finance = {
  collected: number; // nivadlelya period madhe milalela rent
  expenses: number; // nivadlelya period madhe zaleli kharch
  trend: TrendRow[];
  expenseBreakdown: ExpenseSlice[];
  byProperty: PropertyMoney[];
};

// Survatila sarv rikame. Kahich banavlela nahi.
const EMPTY_FINANCE: Finance = { collected: 0, expenses: 0, trend: [], expenseBreakdown: [], byProperty: [] };

// /rent-payments madhun yenara payment (fakt amhala lagnare fields)
type RentPayment = {
  propertyName: string;
  amount: number; // rupees
  date: string; // "YYYY-MM-DD"
  status: "Paid" | "Pending" | "Overdue";
};

// /expenses madhun yenara expense (fakt amhala lagnare fields)
type ExpenseRecord = {
  amount: number; // rupees
  category: string;
  date: string; // "2026-12-05" kinva ISO date
  status: "Paid" | "Pending";
  property: { _id: string; name?: string } | string | null;
};

type PeriodKey = "month" | "quarter" | "year";
type ChartVariant = "bar" | "line"; // Revenue chart: Bar ki Line (smooth area)
// Animation keyframes — bars vaar yetat, line left-to-right kadhli jate, donut bharto
const CHART_ANIMATIONS = `
@keyframes rpt-grow { from { transform: scaleY(0); } }
@keyframes rpt-wipe { from { clip-path: inset(-10% 100% -10% -2%); } to { clip-path: inset(-10% -2% -10% -2%); } }
@keyframes rpt-fade { from { opacity: 0; } }
@keyframes rpt-pop { from { opacity: 0; scale: 0; } }
@keyframes rpt-donut { from { stroke-dasharray: 0 100; } }
@keyframes rpt-bar { from { transform: scaleX(0); } }
.rpt-grow { transform-origin: bottom; animation: rpt-grow 0.7s cubic-bezier(0.22, 1, 0.36, 1) both; }
.rpt-wipe { animation: rpt-wipe 1.1s cubic-bezier(0.22, 1, 0.36, 1) both; }
.rpt-area { animation: rpt-fade 0.9s ease-out 0.5s both; }
.rpt-dot { animation: rpt-pop 0.35s cubic-bezier(0.34, 1.56, 0.64, 1) both; }
.rpt-donut { animation: rpt-donut 1s cubic-bezier(0.22, 1, 0.36, 1) both; }
.rpt-bar { transform-origin: left; animation: rpt-bar 0.9s cubic-bezier(0.22, 1, 0.36, 1) both; }
@media (prefers-reduced-motion: reduce) {
  .rpt-grow, .rpt-wipe, .rpt-area, .rpt-dot, .rpt-donut, .rpt-bar { animation: none; }
}
`;

const CHART_VARIANTS: { key: ChartVariant; label: string }[] = [
  { key: "bar", label: "Bar" },
  { key: "line", label: "Line" },
];

const PERIODS: { key: PeriodKey; label: string; months: number }[] = [
  { key: "month", label: "Month", months: 1 },
  { key: "quarter", label: "Quarter", months: 3 },
  { key: "year", label: "Fin. Year", months: 12 },
];

type SortKey = "name" | "occupancy" | "rent";
const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: "occupancy", label: "Occupancy" },
  { key: "rent", label: "Rent" },
  { key: "name", label: "Name" },
];

type Slice = { label: string; value: number };
type IconType = ComponentType<{ className?: string }>;

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Donut chart che rang
const COLORS = ["#4f46e5", "#10b981", "#f59e0b", "#0ea5e9", "#f43f5e", "#8b5cf6", "#14b8a6", "#ec4899"];
const MAX_DONUT_SLICES = 6;

// =============================================================================
// 2. HELPER FUNCTIONS
// =============================================================================

const pad2 = (n: number) => String(n).padStart(2, "0");

// Donut madhe jast slices astil tar mothhe 5 theva, baki "Others" madhe ek kara.
function groupSmallSlices(slices: Slice[], max: number): Slice[] {
  if (slices.length <= max) return slices;
  const top = slices.slice(0, max - 1);
  const othersTotal = slices.slice(max - 1).reduce((sum, s) => sum + s.value, 0);
  return [...top, { label: "Others", value: othersTotal }];
}

// Nivadlelya period madhle mahine: ["2026-04", "2026-05", ...]
//  - Quarter        : chalu calendar quarter (Jan-Mar, Apr-Jun, ...)
//  - Financial year : April te March (India FY)
function getPeriodMonths(period: PeriodKey, today: string): string[] {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7)); // 1 te 12
  const key = (y: number, m: number) => `${y}-${pad2(m)}`;

  if (period === "month") return [key(year, month)];

  if (period === "quarter") {
    const firstMonth = Math.floor((month - 1) / 3) * 3 + 1;
    return [0, 1, 2].map((i) => key(year, firstMonth + i));
  }

  const fyStartYear = month >= 4 ? year : year - 1;
  return Array.from({ length: 12 }, (_, i) => {
    const m = ((3 + i) % 12) + 1; // 4,5,...,12,1,2,3
    return key(m >= 4 ? fyStartYear : fyStartYear + 1, m);
  });
}

// Chart cha pratyek bar: "Month" = pratyek DIVAS, baki = pratyek MAHINA
function getTrendBuckets(period: PeriodKey, today: string): Omit<TrendRow, "revenue" | "expenses">[] {
  if (period === "month") {
    const year = Number(today.slice(0, 4));
    const month = Number(today.slice(5, 7));
    const daysInMonth = new Date(year, month, 0).getDate(); // 28/29/30/31

    return Array.from({ length: daysInMonth }, (_, i) => {
      const day = i + 1;
      return {
        key: `${year}-${pad2(month)}-${pad2(day)}`,
        label: String(day),
        title: `${day} ${MONTH_NAMES[month - 1]} ${year}`,
      };
    });
  }

  return getPeriodMonths(period, today).map((key) => {
    const [year, month] = key.split("-").map(Number);
    return { key, label: MONTH_NAMES[month - 1], title: `${MONTH_NAMES[month - 1]} ${year}` };
  });
}

// Y-axis var chhote naav: 150000 -> ₹1.5L, 25000 -> ₹25K
function formatShort(value: number): string {
  const trim = (n: number) => String(Number(n.toFixed(1)));
  if (value >= 10000000) return `₹${trim(value / 10000000)}Cr`;
  if (value >= 100000) return `₹${trim(value / 100000)}L`;
  if (value >= 1000) return `₹${trim(value / 1000)}K`;
  return `₹${value}`;
}

// Y-axis sathi sundar numbers: max 43,200 asel tar 0, 12K, 24K, 36K, 48K
function getNiceScale(dataMax: number, steps = 4): { max: number; ticks: number[] } {
  const safeMax = dataMax > 0 ? dataMax : 1;
  const rawStep = safeMax / steps;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const normalized = rawStep / magnitude;
  const niceNormalized = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10;
  const step = niceNormalized * magnitude;

  return { max: step * steps, ticks: Array.from({ length: steps + 1 }, (_, i) => step * i) };
}

// Line chart sathi smooth curve banavto.
// points: x aani y donhi 0-100 chya range madhe (SVG viewBox 0 0 100 100).
// Curve kadhi 0 chya khali ya 100 chya var jaat nahi (clamp), mhanun khali-var "dip" disat nahi.
function buildSmoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return "";
  const clampY = (y: number) => Math.min(100, Math.max(0, y));
  let path = `M ${points[0].x} ${points[0].y}`;

  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = clampY(p1.y + (p2.y - p0.y) / 6);
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = clampY(p2.y - (p3.y - p1.y) / 6);

    path += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
  }
  return path;
}

// Line khali baseline paryant bharto (gradient fill sathi)
function buildAreaPath(linePath: string, points: { x: number; y: number }[]): string {
  if (points.length === 0) return "";
  const first = points[0];
  const last = points[points.length - 1];
  return `${linePath} L ${last.x} 100 L ${first.x} 100 Z`;
}

// =============================================================================
// 3. SMALL UI PARTS (fakt ya page sathi)
// =============================================================================

// Segmented control (SaaS style tabs) — period aani sort sathi
function Segmented<T extends string>(props: {
  value: T;
  options: { key: T; label: string }[];
  onChange: (value: T) => void;
  ariaLabel: string;
}) {
  return (
    <div role="tablist" aria-label={props.ariaLabel} className="inline-flex rounded-lg bg-slate-100 p-0.5">
      {props.options.map((option) => {
        const isActive = option.key === props.value;
        return (
          <button
            key={option.key}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => props.onChange(option.key)}
            className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold transition-all ${isActive ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
              }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

// Varchya KPI cards
function KpiCard(props: {
  label: string;
  value: string;
  hint: string;
  icon: IconType;
  color: string;
  bg: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{props.label}</p>
        <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${props.bg}`}>
          <props.icon className={`h-4 w-4 ${props.color}`} />
        </span>
      </div>
      <p className="mt-3 truncate text-2xl font-semibold tabular-nums tracking-tight text-slate-900">{props.value}</p>
      <p className="mt-1 truncate text-xs text-slate-500">{props.hint}</p>
    </div>
  );
}

// Title + description + (optional) right side control asleli panel
function Panel(props: {
  title: string;
  description?: string;
  className?: string;
  right?: ReactNode;
  flush?: boolean; // true = body madhe padding nahi (table sathi)
  children: ReactNode;
}) {
  return (
    <section className={`rounded-xl border border-slate-200 bg-white shadow-xs ${props.className ?? ""}`}>
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-900">{props.title}</h2>
          {props.description && <p className="mt-0.5 text-xs text-slate-500">{props.description}</p>}
        </div>
        {props.right}
      </div>
      <div className={props.flush ? "" : "p-5"}>{props.children}</div>
    </section>
  );
}

// Data nasel tar dakhvaycha message (+ optional button)
function EmptyState(props: { icon: IconType; title: string; text: string; actionLabel?: string; actionHref?: string }) {
  return (
    <div className="flex flex-col items-center gap-1 px-4 py-12 text-center">
      <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-slate-100">
        <props.icon className="h-5 w-5 text-slate-400" />
      </div>
      <p className="text-sm font-semibold text-slate-800">{props.title}</p>
      <p className="max-w-xs text-xs leading-relaxed text-slate-500">{props.text}</p>
      {props.actionLabel && props.actionHref && (
        <Link
          href={props.actionHref}
          className="mt-3 inline-flex h-8 items-center gap-1 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white transition-colors hover:bg-slate-700"
        >
          {props.actionLabel} <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      )}
    </div>
  );
}

// Occupancy badge: High / Medium / Low
function OccupancyBadge({ percent }: { percent: number }) {
  const style =
    percent >= 80
      ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
      : percent >= 40
        ? "bg-amber-50 text-amber-700 ring-amber-200"
        : "bg-rose-50 text-rose-700 ring-rose-200";
  const text = percent >= 80 ? "High" : percent >= 40 ? "Medium" : "Low";

  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${style}`}>
      {text}
    </span>
  );
}

// Revenue vs Expenses chart (Bar kiva Line)
//  - Y-axis (₹ scale) + dashed gridlines
//  - Bar / point var mouse nelyavar tooltip
//  - Line mode: smooth curve + gradient area + dots
//  - Khali summary: Total revenue, Best day/month, Active days/months
function RevenueChart(props: { rows: TrendRow[]; unit: "day" | "month"; variant: ChartVariant }) {
  const { rows, unit, variant } = props;
  const isLine = variant === "line";

  const hasExpenses = rows.some((row) => row.expenses > 0);
  const scale = getNiceScale(Math.max(...rows.flatMap((row) => [row.revenue, row.expenses])));
  const totalRevenue = rows.reduce((sum, row) => sum + row.revenue, 0);
  const bestRow = rows.reduce((best, row) => (row.revenue > best.revenue ? row : best), rows[0]);
  const activeCount = rows.filter((row) => row.revenue > 0).length;

  // Bar chi unchi (% madhe). Paisa asel tar kamit kami 1.5% jyamule dista.
  const heightOf = (value: number) => (value <= 0 ? 0 : Math.max((value / scale.max) * 100, 1.5));

  // 31 divas astil tar 1, 5, 10, 15... labels dakhva
  const showLabel = (index: number) => rows.length <= 16 || index === 0 || (index + 1) % 5 === 0;

  const columns = { gridTemplateColumns: `repeat(${rows.length}, minmax(0, 1fr))` };
  const gapClass = isLine ? "gap-0" : "gap-0.5";

  // ----- Line chart sathi points -----
  // x: pratyek column chya madhyavar (X-axis labels shi match). y: 100 = var, 0 = khali.
  const yOf = (value: number) => (value <= 0 ? 0 : Math.min(100, (value / scale.max) * 100));
  const toPoints = (pick: (row: TrendRow) => number) =>
    rows.map((row, index) => ({ x: ((index + 0.5) / rows.length) * 100, y: 100 - yOf(pick(row)) }));

  const revenuePoints = toPoints((row) => row.revenue);
  const expensePoints = toPoints((row) => row.expenses);
  const revenueLine = buildSmoothPath(revenuePoints);
  const expenseLine = buildSmoothPath(expensePoints);
  const revenueArea = buildAreaPath(revenueLine, revenuePoints);
  const expenseArea = buildAreaPath(expenseLine, expensePoints);

  // Kami points (<= 12) asel tar dots nehmi dakhva, jast asel tar fakt hover la
  const alwaysShowDots = rows.length <= 12;
  const dotBase =
    "absolute left-1/2 h-2.5 w-2.5 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-white shadow-sm transition-all group-hover:scale-125 group-hover:opacity-100";
  const dotVisibility = alwaysShowDots ? "opacity-100" : "opacity-0";

  return (
    <>
      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-600">
        <span className="flex items-center gap-1.5">
          <span className={`h-2.5 w-2.5 bg-emerald-500 ${isLine ? "rounded-full" : "rounded-sm"}`} /> Revenue
        </span>
        <span className={`flex items-center gap-1.5 ${hasExpenses ? "" : "text-slate-400"}`}>
          <span className={`h-2.5 w-2.5 bg-rose-400 ${isLine ? "rounded-full" : "rounded-sm"}`} /> Expenses
          {!hasExpenses && <span className="text-[11px]">(no data yet)</span>}
        </span>
      </div>

      <div className="mt-5 flex gap-2">
        {/* Y-axis labels */}
        <div className="relative h-60 w-12 shrink-0">
          {scale.ticks.map((tick) => (
            <span
              key={tick}
              className="absolute right-1 translate-y-1/2 text-[10px] font-medium tabular-nums text-slate-400"
              style={{ bottom: `${(tick / scale.max) * 100}%` }}
            >
              {formatShort(tick)}
            </span>
          ))}
        </div>

        <div className="min-w-0 flex-1">
          {/* Plot area */}
          <div className="relative h-60 border-b border-slate-200">
            {/* Dashed gridlines */}
            {scale.ticks.slice(1).map((tick) => (
              <div
                key={tick}
                className="absolute inset-x-0 border-t border-dashed border-slate-100"
                style={{ bottom: `${(tick / scale.max) * 100}%` }}
              />
            ))}

            {isLine ? (
              <>
                {/* Smooth lines + gradient area */}
                <svg
                  key={`${rows[0]?.key}-${rows.length}`}
                  className="rpt-wipe absolute inset-0 h-full w-full overflow-visible"
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="reports-revenue-fill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10b981" stopOpacity="0.3" />
                      <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
                    </linearGradient>
                    <linearGradient id="reports-expense-fill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#fb7185" stopOpacity="0.22" />
                      <stop offset="100%" stopColor="#fb7185" stopOpacity="0" />
                    </linearGradient>
                  </defs>

                  <path className="rpt-area" d={revenueArea} fill="url(#reports-revenue-fill)" />
                  {hasExpenses && <path className="rpt-area" d={expenseArea} fill="url(#reports-expense-fill)" />}

                  <path
                    d={revenueLine}
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />
                  {hasExpenses && (
                    <path
                      d={expenseLine}
                      fill="none"
                      stroke="#fb7185"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  )}
                </svg>

                {/* Dots + hover guide + tooltip (pratyek day/month sathi ek column) */}
                <div className="absolute inset-0 grid gap-0" style={columns}>
                  {rows.map((row, rowIndex) => (
                    <div key={row.key} className="group relative h-full hover:bg-slate-50/80">
                      <span className="pointer-events-none absolute inset-y-0 left-1/2 hidden w-px bg-slate-200 group-hover:block" />

                      <span
                        className={`rpt-dot ${dotBase} ${dotVisibility} bg-emerald-500`}
                        style={{ bottom: `${yOf(row.revenue)}%`, animationDelay: `${300 + rowIndex * 40}ms` }}
                      />
                      {hasExpenses && (
                        <span
                          className={`rpt-dot ${dotBase} ${dotVisibility} bg-rose-400`}
                          style={{ bottom: `${yOf(row.expenses)}%`, animationDelay: `${340 + rowIndex * 40}ms` }}
                        />
                      )}

                      <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-900 px-3 py-2 text-[11px] font-medium text-white shadow-xl group-hover:block">
                        <p className="font-semibold">{row.title}</p>
                        <p className="text-slate-300">Revenue: {formatRent(row.revenue)}</p>
                        {hasExpenses && <p className="text-slate-300">Expenses: {formatRent(row.expenses)}</p>}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <>
                {/* Bars */}
                <div className="absolute inset-0 grid gap-0.5" style={columns}>
                  {rows.map((row, rowIndex) => (
                    <div
                      key={row.key}
                      className="group relative flex h-full items-end justify-center gap-0.5 rounded-t-sm hover:bg-indigo-50/60"
                    >
                      <div
                        className="rpt-grow w-full max-w-[22px] flex-1 rounded-t-sm bg-emerald-500 transition-colors group-hover:bg-emerald-600"
                        style={{ height: `${heightOf(row.revenue)}%`, animationDelay: `${rowIndex * 25}ms` }}
                      />
                      {hasExpenses && (
                        <div
                          className="rpt-grow w-full max-w-[22px] flex-1 rounded-t-sm bg-rose-400 transition-colors group-hover:bg-rose-500"
                          style={{ height: `${heightOf(row.expenses)}%`, animationDelay: `${rowIndex * 25 + 60}ms` }}
                        />
                      )}

                      {/* Tooltip (mouse nelyavar) */}
                      <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-900 px-3 py-2 text-[11px] font-medium text-white shadow-xl group-hover:block">
                        <p className="font-semibold">{row.title}</p>
                        <p className="text-slate-300">Revenue: {formatRent(row.revenue)}</p>
                        {hasExpenses && <p className="text-slate-300">Expenses: {formatRent(row.expenses)}</p>}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* X-axis labels */}
          <div className={`mt-2 grid ${gapClass}`} style={columns}>
            {rows.map((row, index) => (
              <p key={row.key} className="text-center text-[11px] font-medium text-slate-500">
                {showLabel(index) ? row.label : ""}
              </p>
            ))}
          </div>
        </div>
      </div>

      {/* Summary */}
      <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Total revenue</p>
          <p className="mt-0.5 text-lg font-semibold tabular-nums text-slate-900">{formatRent(totalRevenue)}</p>
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Best {unit}</p>
          <p className="mt-0.5 truncate text-lg font-semibold tabular-nums text-slate-900">
            {bestRow.revenue > 0 ? `${bestRow.title} · ${formatRent(bestRow.revenue)}` : "—"}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Active {unit}s
          </p>
          <p className="mt-0.5 text-lg font-semibold tabular-nums text-slate-900">
            {activeCount} <span className="text-sm font-normal text-slate-500">of {rows.length}</span>
          </p>
        </div>
      </div>
    </>
  );
}

// Collection progress: expected rent madhun kiti milala
function CollectionProgress(props: { expected: number; collected: number; rate: number | null }) {
  const remaining = Math.max(0, props.expected - props.collected);
  const barWidth = props.rate === null ? 0 : Math.min(100, props.rate);

  return (
    <div>
      <div className="flex items-end justify-between">
        <p className="text-3xl font-semibold tabular-nums tracking-tight text-slate-900">
          {props.rate === null ? "—" : `${props.rate}%`}
        </p>
        <p className="pb-1 text-xs text-slate-500">of expected rent collected</p>
      </div>

      <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
        <div className="rpt-bar h-full rounded-full bg-emerald-500" style={{ width: `${barWidth}%` }} />
      </div>

      <dl className="mt-4 space-y-2.5 text-sm">
        <div className="flex items-center justify-between">
          <dt className="flex items-center gap-2 text-slate-600">
            <span className="h-2 w-2 rounded-full bg-emerald-500" /> Collected
          </dt>
          <dd className="font-semibold tabular-nums text-slate-900">{formatRent(props.collected)}</dd>
        </div>
        <div className="flex items-center justify-between">
          <dt className="flex items-center gap-2 text-slate-600">
            <span className="h-2 w-2 rounded-full bg-amber-400" /> Remaining
          </dt>
          <dd className="font-semibold tabular-nums text-slate-900">{formatRent(remaining)}</dd>
        </div>
        <div className="flex items-center justify-between border-t border-slate-100 pt-2.5">
          <dt className="text-slate-600">Expected</dt>
          <dd className="font-semibold tabular-nums text-slate-900">{formatRent(props.expected)}</dd>
        </div>
      </dl>
    </div>
  );
}

// Donut chart (madhe jaga asleli pie), SVG ne kadhlela.
// `centerValue` = madhe moth text.
function Donut(props: { slices: Slice[]; centerValue: string; centerLabel: string; format: (n: number) => string }) {
  const total = props.slices.reduce((sum, s) => sum + s.value, 0);
  const radius = 15.9155; // yamule circle chi lambi barobar 100 hote (% sope jatat)

  // Pratyek slice kuthe survat hote (offset) aani kiti motha aahe (share) te kadha
  const arcs = props.slices.reduce<{ offset: number; arcs: { share: number; offset: number }[] }>(
    (result, slice) => {
      const share = total > 0 ? (slice.value / total) * 100 : 0;
      return {
        offset: result.offset + share,
        arcs: [...result.arcs, { share, offset: result.offset }],
      };
    },
    { offset: 0, arcs: [] },
  ).arcs;

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row">
      <div className="relative h-40 w-40 shrink-0">
        <svg viewBox="0 0 42 42" className="h-full w-full -rotate-90">
          <circle cx="21" cy="21" r={radius} fill="none" stroke="#f1f5f9" strokeWidth="4.5" />
          {arcs.map((arc, index) => (
            <circle
              key={index}
              cx="21"
              cy="21"
              r={radius}
              fill="none"
              className="rpt-donut"
              style={{ animationDelay: `${index * 120}ms` }}
              stroke={COLORS[index % COLORS.length]}
              strokeWidth="4.5"
              strokeDasharray={`${arc.share} ${100 - arc.share}`}
              strokeDashoffset={-arc.offset}
            />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-xl font-semibold tabular-nums text-slate-900">{props.centerValue}</span>
          <span className="text-[11px] font-medium text-slate-500">{props.centerLabel}</span>
        </div>
      </div>

      {/* Legend: rang + naav + amount + % */}
      <ul className="w-full min-w-0 flex-1 space-y-2.5">
        {props.slices.map((slice, index) => (
          <li key={index} className="flex items-center justify-between gap-3 text-sm">
            <span className="flex min-w-0 items-center gap-2">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: COLORS[index % COLORS.length] }} />
              <span className="truncate text-slate-700">{slice.label}</span>
            </span>
            <span className="shrink-0 font-semibold tabular-nums text-slate-900">
              {props.format(slice.value)}
              <span className="ml-1.5 text-xs font-normal text-slate-400">{Math.round(arcs[index].share)}%</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Insight card (Best / Needs attention / Vacant)
function InsightCard(props: { label: string; title: string; text: string; icon: IconType; color: string; bg: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${props.bg}`}>
        <props.icon className={`h-5 w-5 ${props.color}`} />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{props.label}</p>
        <p className="truncate text-sm font-semibold text-slate-900">{props.title}</p>
        <p className="truncate text-xs text-slate-500">{props.text}</p>
      </div>
    </div>
  );
}

// Data yeyparyant dakhvaycha grey placeholder
function LoadingSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-5">
        {[1, 2, 3, 4, 5].map((n) => (
          <div key={n} className="h-[118px] animate-pulse rounded-xl bg-slate-100" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="h-[420px] animate-pulse rounded-xl bg-slate-100 lg:col-span-2" />
        <div className="h-[420px] animate-pulse rounded-xl bg-slate-100" />
      </div>
    </div>
  );
}

// =============================================================================
// 4. MAIN PAGE
// =============================================================================

export default function ReportsPage() {
  // ---------------------------------------------------------------------------
  // STATES
  // ---------------------------------------------------------------------------
  const [properties, setProperties] = useState<Property[]>([]);
  const [payments, setPayments] = useState<RentPayment[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  // Aajchi date "YYYY-MM-DD". useEffect madhe set hote (render madhe new Date() chalat nahi)
  const [today, setToday] = useState("");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [period, setPeriod] = useState<PeriodKey>("year");
  const [chartVariant, setChartVariant] = useState<ChartVariant>("bar"); // Bar / Line toggle
  const [sortBy, setSortBy] = useState<SortKey>("occupancy");

  // ---------------------------------------------------------------------------
  // DATA LOAD
  // ---------------------------------------------------------------------------
  const loadData = useCallback(async () => {
    try {
      // Properties aani rent payments donhi ekach veli load kara.
      // Payments kinva expenses fail zale tari page chalto (fakt te paise rikame rahtat).
      const [propertiesRes, paymentsRes, expensesRes] = await Promise.allSettled([
        api.get<Property[] | { data: Property[] }>("/properties"),
        api.get<RentPayment[] | { data?: RentPayment[] }>("/rent-payments"),
        api.get<ExpenseRecord[] | { data?: ExpenseRecord[] }>("/expenses"),
      ]);

      const now = new Date();
      setToday(`${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`);
      setError("");
      if (propertiesRes.status === "rejected") throw propertiesRes.reason;
      const response = propertiesRes.value;
      const list = Array.isArray(response) ? response : (response.data ?? []);
      setProperties(list.map(cleanProperty));

      if (paymentsRes.status === "fulfilled") {
        const value = paymentsRes.value;
        setPayments(Array.isArray(value) ? value : (value?.data ?? []));
      }

      if (expensesRes.status === "fulfilled") {
        const value = expensesRes.value;
        setExpenses(Array.isArray(value) ? value : (value?.data ?? []));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your data.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const handleRefresh = () => {
    setRefreshing(true);
    setError("");
    void loadData();
  };

  useEffect(() => {
    // Data updates occur after the asynchronous API requests settle.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData();
  }, [loadData]);

  // ---------------------------------------------------------------------------
  // FINANCE: Paid rent payments aani Paid expenses varun sarve numbers
  //  - Collected / Expenses / Net, monthly (kinva daily) chart
  //  - Expense breakdown (category-wise) aani property-wise collected + expenses
  // ---------------------------------------------------------------------------
  const finance = useMemo<Finance>(() => {
    if (!today) return EMPTY_FINANCE;

    // Period madhle bars (divas kinva mahine)
    const buckets = getTrendBuckets(period, today);
    const keyLength = buckets[0].key.length; // 10 = divas ("2026-12-05"), 7 = mahina ("2026-12")
    const bucketKeys = new Set(buckets.map((b) => b.key));
    const inPeriod = (date: string) => bucketKeys.has((date ?? "").slice(0, keyLength));

    // Fakt Paid payments aani Paid expenses, ya period madhle
    const paidPayments = payments.filter((p) => p.status === "Paid" && inPeriod(p.date));
    const paidExpenses = expenses.filter((e) => e.status === "Paid" && inPeriod(e.date));
    if (paidPayments.length === 0 && paidExpenses.length === 0) return EMPTY_FINANCE;

    // Property che naav -> id (payment madhe fakt propertyName aahe)
    const idByName = new Map(properties.map((p) => [p.name.trim().toLowerCase(), getId(p)]));

    const revenueByBucket = new Map<string, number>();
    const expensesByBucket = new Map<string, number>();
    const collectedById = new Map<string, number>();
    const expensesById = new Map<string, number>();
    const expensesByCategory = new Map<string, number>();

    // Map madhe rakkam jama karto
    const add = (map: Map<string, number>, key: string, amount: number) =>
      map.set(key, (map.get(key) ?? 0) + amount);

    paidPayments.forEach((p) => {
      const amount = Number(p.amount) || 0;
      add(revenueByBucket, p.date.slice(0, keyLength), amount);

      const propertyId = idByName.get((p.propertyName ?? "").trim().toLowerCase());
      if (propertyId) add(collectedById, propertyId, amount);
    });

    paidExpenses.forEach((e) => {
      const amount = Number(e.amount) || 0;
      add(expensesByBucket, e.date.slice(0, keyLength), amount);
      add(expensesByCategory, e.category || "Other", amount);

      // Expense madhe property object (_id, name) kinva fakt id string asu shakto
      const propertyId = typeof e.property === "object" && e.property !== null ? e.property._id : e.property;
      if (propertyId) add(expensesById, propertyId, amount);
    });

    const propertyIds = new Set([...collectedById.keys(), ...expensesById.keys()]);

    return {
      collected: paidPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0),
      expenses: paidExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0),
      trend: buckets.map((bucket) => ({
        ...bucket,
        revenue: revenueByBucket.get(bucket.key) ?? 0,
        expenses: expensesByBucket.get(bucket.key) ?? 0,
      })),
      expenseBreakdown: [...expensesByCategory]
        .map(([category, amount]) => ({ category, amount }))
        .sort((a, b) => b.amount - a.amount),
      byProperty: [...propertyIds].map((propertyId) => ({
        propertyId,
        collected: collectedById.get(propertyId) ?? 0,
        expenses: expensesById.get(propertyId) ?? 0,
      })),
    };
  }, [payments, expenses, properties, period, today]);

  // ---------------------------------------------------------------------------
  // NUMBERS (data varun kadhlele)
  // ---------------------------------------------------------------------------
  const totals = useMemo(() => calculateTotals(properties), [properties]);

  const months = PERIODS.find((p) => p.key === period)?.months ?? 1;
  const expectedRent = totals.totalRent * months; // ya period madhe kiti rent yayla pahije
  const collectionRate = expectedRent > 0 ? Math.round((finance.collected / expectedRent) * 100) : null;
  const netIncome = finance.collected - finance.expenses;
  const vacantUnits = Math.max(0, totals.totalUnits - totals.totalOccupied);

  // propertyId -> tya property cha collected/expenses (table madhe lookup sathi)
  const moneyByProperty = useMemo(() => {
    const map = new Map<string, PropertyMoney>();
    finance.byProperty.forEach((row) => map.set(row.propertyId, row));
    return map;
  }, [finance.byProperty]);

  // Table cha total row sathi
  const tableTotals = useMemo(() => {
    const collected = finance.byProperty.reduce((sum, row) => sum + row.collected, 0);
    const expenses = finance.byProperty.reduce((sum, row) => sum + row.expenses, 0);
    return { collected, expenses, net: collected - expenses, unlinked: finance.collected - collected };
  }, [finance.byProperty, finance.collected]);

  // Occupancy jast -> kami (best aani weakest property kadhayla)
  const byOccupancy = useMemo(
    () => [...properties].sort((a, b) => getOccupancyPercent(b) - getOccupancyPercent(a)),
    [properties],
  );
  const bestProperty = byOccupancy[0];
  const weakestProperty = byOccupancy[byOccupancy.length - 1];

  // Table sathi nivadlelya prakare sort keleli list
  const sortedProperties = useMemo(() => {
    const copy = [...properties];
    if (sortBy === "name") copy.sort((a, b) => a.name.localeCompare(b.name));
    if (sortBy === "occupancy") copy.sort((a, b) => getOccupancyPercent(b) - getOccupancyPercent(a));
    if (sortBy === "rent") copy.sort((a, b) => b.rent - a.rent);
    return copy;
  }, [properties, sortBy]);

  // ---------------------------------------------------------------------------
  // CHART DATA
  // ---------------------------------------------------------------------------
  const occupancySlices: Slice[] = [
    { label: "Occupied units", value: totals.totalOccupied },
    { label: "Vacant units", value: vacantUnits },
  ];

  const rentSlices = useMemo(
    () =>
      groupSmallSlices(
        properties
          .filter((p) => p.rent > 0)
          .map((p) => ({ label: p.name, value: p.rent }))
          .sort((a, b) => b.value - a.value),
        MAX_DONUT_SLICES,
      ),
    [properties],
  );

  const expenseSlices: Slice[] = finance.expenseBreakdown.map((e) => ({ label: e.category, value: e.amount }));

  // Chart cha unit: Month = divas, baki = mahine
  const chartUnit = period === "month" ? "day" : "month";
  const chartDescription = period === "month" ? "Day by day · this month" : "Month by month";

  // Data load fail zala aani kahich nahi, tar khote "No units yet" dakhvaycha nahi
  const loadFailed = !loading && error !== "" && properties.length === 0;

  // ---------------------------------------------------------------------------
  // EXPORT CSV (Excel madhe ughadto)
  // ---------------------------------------------------------------------------
  function exportCsv() {
    const header = ["Property", "Location", "Units", "Occupied", "Occupancy %", "Monthly Rent (INR)", "Collected (INR)", "Expenses (INR)"];

    const rows = sortedProperties.map((p) => {
      const money = moneyByProperty.get(getId(p));
      return [
        p.name,
        p.location,
        p.units,
        p.occupied,
        getOccupancyPercent(p),
        p.rent,
        money ? money.collected : "",
        money ? money.expenses : "",
      ];
    });

    const csv = [header, ...rows]
      .map((row) => row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\n");

    // "﻿" (BOM) mhanje Excel madhe ₹ aani Marathi/Hindi naave barobar distat
    const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `property-report-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  // ===========================================================================
  // UI
  // ===========================================================================
  return (
    <div className="mx-auto w-full max-w-screen-xl space-y-6 px-4 pb-20 sm:px-6 lg:px-8">
      {/* Chart animations (fakt "from" dile aahe, "to" mhanje element chi khari value) */}
      <style>{CHART_ANIMATIONS}</style>
      {/* ------------------------------ HEADER ------------------------------ */}
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">Analytics</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">Reports</h1>
          <p className="mt-1 text-sm text-slate-500">Income, occupancy and performance across your portfolio</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <Segmented value={period} options={PERIODS} onChange={setPeriod} ariaLabel="Report period" />

          <Button
            variant="outline"
            size="icon"
            onClick={handleRefresh}
            disabled={loading || refreshing}
            title="Refresh"
            aria-label="Refresh"
          >
            <RefreshCw className={refreshing ? "animate-spin" : ""} />
          </Button>
          <Button variant="outline" size="icon" onClick={() => window.print()} title="Print" aria-label="Print">
            <Printer />
          </Button>
          <Button
            onClick={exportCsv}
            disabled={properties.length === 0}
            className="gap-2 bg-indigo-600 text-white hover:bg-indigo-700"
          >
            <Download /> Export CSV
          </Button>
        </div>
      </header>

      {/* ------------------------------ ERROR ------------------------------ */}
      {error && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span className="flex-1">Could not load your data: {error}</span>
          <Button
            size="sm"
            variant="outline"
            onClick={handleRefresh}
            disabled={refreshing}
            className="gap-1.5 border-rose-300 bg-white text-rose-800"
          >
            {refreshing ? <Loader2 className="animate-spin" /> : <RefreshCw />} Try again
          </Button>
        </div>
      )}

      {/* ------------------------------ CONTENT ------------------------------ */}
      {loading ? (
        <LoadingSkeleton />
      ) : loadFailed ? null : (
        <>
          {/* ===== KPI cards ===== */}
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-5">
            <KpiCard
              label="Expected rent"
              value={formatRent(expectedRent)}
              hint={`${months} ${months === 1 ? "month" : "months"} of rent`}
              icon={IndianRupee}
              color="text-violet-600"
              bg="bg-violet-50"
            />
            <KpiCard
              label="Collected"
              value={formatRent(finance.collected)}
              hint={collectionRate === null ? "Waiting for payments" : `${collectionRate}% collection rate`}
              icon={Wallet}
              color="text-emerald-600"
              bg="bg-emerald-50"
            />
            <KpiCard
              label="Expenses"
              value={formatRent(finance.expenses)}
              hint="Paid expenses in this period"
              icon={BarChart3}
              color="text-rose-600"
              bg="bg-rose-50"
            />
            <KpiCard
              label="Net income"
              value={formatRent(netIncome)}
              hint="Collected minus expenses"
              icon={TrendingUp}
              color="text-indigo-600"
              bg="bg-indigo-50"
            />
            <KpiCard
              label="Occupancy"
              value={`${totals.occupancyRate}%`}
              hint={`${totals.totalOccupied} of ${totals.totalUnits} units`}
              icon={Home}
              color="text-sky-600"
              bg="bg-sky-50"
            />
          </div>

          {/* ===== Revenue chart (2/3) + Collection progress (1/3) ===== */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Panel
              title="Revenue vs Expenses"
              description={chartDescription}
              className="lg:col-span-2"
              right={<Segmented value={chartVariant} options={CHART_VARIANTS} onChange={setChartVariant} ariaLabel="Chart type" />}
            >
              {finance.trend.length === 0 ? (
                <EmptyState
                  icon={BarChart3}
                  title="No paid rent or expenses in this period"
                  text="Paid rent payments and paid expenses of the selected period appear here."
                  actionLabel="Record Payment"
                  actionHref="/rent-payments"
                />
              ) : (
                <RevenueChart rows={finance.trend} unit={chartUnit} variant={chartVariant} />
              )}
            </Panel>

            <Panel title="Collection progress" description="Collected vs expected rent">
              {expectedRent === 0 ? (
                <EmptyState
                  icon={Wallet}
                  title="No rent to collect"
                  text="Add a property with a monthly rent to track collection."
                  actionLabel="Add Property"
                  actionHref="/properties"
                />
              ) : (
                <CollectionProgress expected={expectedRent} collected={finance.collected} rate={collectionRate} />
              )}
            </Panel>
          </div>

          {/* ===== Occupancy donut + Rent share donut ===== */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Panel title="Occupancy" description="Occupied vs vacant units">
              {totals.totalUnits === 0 ? (
                <EmptyState
                  icon={Home}
                  title="No units yet"
                  text="Add a property with units to see your occupancy split."
                  actionLabel="Add Property"
                  actionHref="/properties"
                />
              ) : (
                <Donut
                  slices={occupancySlices}
                  centerValue={`${totals.occupancyRate}%`}
                  centerLabel="occupied"
                  format={(n) => `${n}`}
                />
              )}
            </Panel>

            <Panel title="Rent by property" description="Each property's share of monthly rent">
              {rentSlices.length === 0 ? (
                <EmptyState
                  icon={PieChartIcon}
                  title="No rent data yet"
                  text="Properties with a monthly rent will be compared here."
                  actionLabel="Add Property"
                  actionHref="/properties"
                />
              ) : (
                <Donut
                  slices={rentSlices}
                  centerValue={formatRent(totals.totalRent)}
                  centerLabel="per month"
                  format={formatRent}
                />
              )}
            </Panel>
          </div>

          {/* ===== Expense breakdown (data aalyavar donut, nahitar empty) ===== */}
          {expenseSlices.length > 0 && (
            <Panel title="Expense breakdown" description="Where the money goes">
              <Donut
                slices={expenseSlices}
                centerValue={formatRent(finance.expenses)}
                centerLabel="total"
                format={formatRent}
              />
            </Panel>
          )}

          {/* ===== Insights ===== */}
          {bestProperty && weakestProperty && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <InsightCard
                label="Best occupancy"
                title={bestProperty.name}
                text={`${getOccupancyPercent(bestProperty)}% of units occupied`}
                icon={Trophy}
                color="text-emerald-600"
                bg="bg-emerald-50"
              />
              <InsightCard
                label="Needs attention"
                title={weakestProperty.name}
                text={`${getOccupancyPercent(weakestProperty)}% of units occupied`}
                icon={AlertCircle}
                color="text-amber-600"
                bg="bg-amber-50"
              />
              <InsightCard
                label="Vacant units"
                title={`${vacantUnits} to fill`}
                text={`across ${totals.totalProperties} ${totals.totalProperties === 1 ? "property" : "properties"}`}
                icon={Building2}
                color="text-indigo-600"
                bg="bg-indigo-50"
              />
            </div>
          )}

          {/* ===== Property performance table ===== */}
          <Panel
            title="Property performance"
            description="Occupancy, rent and income for each property"
            flush
            right={
              <div className="print:hidden">
                <Segmented value={sortBy} options={SORT_OPTIONS} onChange={setSortBy} ariaLabel="Sort properties" />
              </div>
            }
          >
            {properties.length === 0 ? (
              <EmptyState
                icon={Building2}
                title="No properties to report on"
                text="Add your first property and its performance will appear here."
                actionLabel="Add Property"
                actionHref="/properties"
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50/70 text-[11px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Property</th>
                      <th className="px-4 py-3 font-semibold">Occupancy</th>
                      <th className="px-4 py-3 text-right font-semibold">Monthly rent</th>
                      <th className="px-4 py-3 text-right font-semibold">Collected</th>
                      <th className="px-4 py-3 text-right font-semibold">Expenses</th>
                      <th className="px-5 py-3 text-right font-semibold">Net</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {sortedProperties.map((property) => {
                      const occupancy = getOccupancyPercent(property);
                      const money = moneyByProperty.get(getId(property));
                      const net = money ? money.collected - money.expenses : null;

                      // Occupancy bar cha rang: 80%+ hirva, 40%+ pivla, baki laal
                      const barColor = occupancy >= 80 ? "bg-emerald-500" : occupancy >= 40 ? "bg-amber-500" : "bg-rose-500";
                      const netColor = net === null ? "text-slate-400" : net >= 0 ? "text-emerald-700" : "text-rose-700";

                      return (
                        <tr key={getId(property)} className="transition-colors hover:bg-slate-50/60">
                          <td className="px-5 py-3.5">
                            <p className="font-semibold text-slate-900">{property.name}</p>
                            <p className="text-xs text-slate-500">
                              {property.occupied} of {property.units} units
                              {property.location ? ` · ${property.location}` : ""}
                            </p>
                          </td>

                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-3">
                              <div className="w-24">
                                <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                                  <div className={`h-full rounded-full ${barColor}`} style={{ width: `${occupancy}%` }} />
                                </div>
                              </div>
                              <span className="w-9 text-xs font-semibold tabular-nums text-slate-700">{occupancy}%</span>
                              <OccupancyBadge percent={occupancy} />
                            </div>
                          </td>

                          <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-slate-900">
                            {formatRent(property.rent)}
                          </td>
                          <td className="px-4 py-3.5 text-right tabular-nums text-slate-700">
                            {money ? formatRent(money.collected) : "—"}
                          </td>
                          <td className="px-4 py-3.5 text-right tabular-nums text-slate-700">
                            {money ? formatRent(money.expenses) : "—"}
                          </td>
                          <td className={`px-5 py-3.5 text-right font-semibold tabular-nums ${netColor}`}>
                            {net === null ? "—" : formatRent(net)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>

                  {/* Total row */}
                  <tfoot className="border-t border-slate-200 bg-slate-50/70 text-sm font-semibold text-slate-900">
                    <tr>
                      <td className="px-5 py-3" colSpan={2}>
                        Total · {totals.totalProperties} {totals.totalProperties === 1 ? "property" : "properties"}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">{formatRent(totals.totalRent)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{formatRent(tableTotals.collected)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{formatRent(tableTotals.expenses)}</td>
                      <td className="px-5 py-3 text-right tabular-nums">{formatRent(tableTotals.net)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </Panel>

          {/* ===== Footnotes ===== */}
          <div className="space-y-1 text-xs text-slate-500">
            {tableTotals.unlinked > 0 && (
              <p>
                {formatRent(tableTotals.unlinked)} collected is not shown in the table because the payment&apos;s property
                name does not match any property.
              </p>
            )}
            <p>Collected counts Paid rent payments. Expenses count only bills marked Paid.</p>
          </div>
        </>
      )}
    </div>
  );
}