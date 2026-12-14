"use client";
// हे Next.js App Router पेज आहे: संबंधित URL वर UI दाखवते आणि API मधून डेटा आणते.
import { useCallback, useEffect, useState } from "react";
import { api } from '@/lib/api-client';
import {
  Plus,
  Search,
  IndianRupee,
  Clock,
  Calendar,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Building2,
  Receipt,
  Pencil,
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

// =============================================================================
// TypeScript Interfaces
// =============================================================================
interface Expense {
  _id: string;
  title: string;
  category: string;
  amount: number;
  property: PropertyRef | string;
  date: string;
  paymentMethod: string;
  status: "Paid" | "Pending";
  paidTo?: string;
  notes?: string;
  createdAt: string;
}

interface ExpensesSummary {
  totalExpenses: number;
  totalCount: number;
  thisMonthExpenses: number;
  pendingCount: number;
  pendingAmount: number;
}

interface PropertyRef {
  _id: string;
  name: string;
}

interface PropertyOption {
  _id: string;
  name: string;
  location?: string;
}

export default function ExpensesPage() {
  // =============================================================================
  // States
  // =============================================================================
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [summary, setSummary] = useState<ExpensesSummary | null>(null);
  const [properties, setProperties] = useState<PropertyOption[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  // Search & Filter States
  const [searchTerm, setSearchTerm] = useState("");
  const [selectCategory, setSelectCategory] = useState("All");
  const [selectStatus, setSelectStatus] = useState("All");

  // Modal & Edit States
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [viewingExpense, setViewingExpense] = useState<Expense | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    title: "",
    category: "",
    amount: "",
    property: "",
    date: "",
    paymentMethod: "UPI",
    status: "Paid" as "Paid" | "Pending",
    paidTo: "",
    notes: "",
  });

  // =============================================================================
  // Fetch Data from Backend
  // =============================================================================
  const fetchExpensesData = useCallback(async () => {
    try {
      const [expensesRes, summaryRes, propsRes] = await Promise.all([
        api.get<Expense[]>("/expenses"),
        api.get<ExpensesSummary>("/expenses/summary"),
        api.get<PropertyOption[] | { data: PropertyOption[] }>("/properties"),
      ]);

      setError(null);
      setExpenses(Array.isArray(expensesRes) ? expensesRes : []);
      setSummary(summaryRes || null);

      const propList = Array.isArray(propsRes)
        ? propsRes
        : (propsRes as { data: PropertyOption[] })?.data || [];
      setProperties(propList);

      setFormData((prev) =>
        propList.length > 0 && !prev.property
          ? { ...prev, property: propList[0]._id }
          : prev,
      );
    } catch (err: unknown) {
      console.error("Failed to fetch expenses:", err);
      const msg = err instanceof Error ? err.message : "Failed to fetch expenses";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Data updates occur after the asynchronous API requests settle.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchExpensesData();
  }, [fetchExpensesData]);

  // Open Create Modal
  const handleOpenCreateModel = () => {
    setEditingExpense(null);
    setFormData({
      title: "",
      category: "Maintenance",
      amount: "",
      property: properties[0]?._id || "",
      date: new Date().toISOString().split("T")[0],
      paymentMethod: "UPI",
      paidTo: "",
      status: "Paid",
      notes: "",
    });
    setIsModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEditModel = (item: Expense) => {
    setEditingExpense(item);

    const propId =
      typeof item.property === "object" && item.property !== null
        ? item.property._id
        : (item.property as string) || properties[0]?._id || "";

    const formattedDate = item.date
      ? new Date(item.date).toISOString().split("T")[0]
      : new Date().toISOString().split("T")[0];

    setFormData({
      title: item.title,
      category: item.category,
      amount: String(item.amount),
      property: propId,
      date: formattedDate,
      paymentMethod: item.paymentMethod,
      status: item.status,
      paidTo: item.paidTo || "",
      notes: item.notes || "",
    });
    setIsModalOpen(true);
  };

  // =============================================================================
  // Save or Update Expense (POST / PATCH)
  // =============================================================================
  const handleSubmitExpenses = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.title.trim()) {
      alert("Please enter an expense title.");
      return;
    }
    if (!formData.amount || Number(formData.amount) <= 0) {
      alert("Please enter a valid amount.");
      return;
    }
    if (!formData.property) {
      alert("Please select a property.");
      return;
    }

    try {
      setSubmitting(true);

      const payload = {
        ...formData,
        amount: Number(formData.amount),
      };

      if (editingExpense) {
        await api.patch(`/expenses/${editingExpense._id}`, payload);
      } else {
        await api.post("/expenses", payload);
      }

      setIsModalOpen(false);
      setEditingExpense(null);

      setFormData({
        title: "",
        category: "Maintenance",
        amount: "",
        property: properties[0]?._id || "",
        date: new Date().toISOString().split("T")[0],
        paymentMethod: "UPI",
        status: "Paid",
        paidTo: "",
        notes: "",
      });

      await fetchExpensesData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to save expense";
      alert(msg);
    } finally {
      setSubmitting(false);
    }
  };

  // Status Toggle (Pending <-> Paid)
  const handleToggleStatus = async (item: Expense) => {
    const nextStatus = item.status === "Paid" ? "Pending" : "Paid";
    try {
      await api.patch(`/expenses/${item._id}`, { status: nextStatus });
      fetchExpensesData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to update status";
      alert(msg);
    }
  };

  // Delete Expense
  const handleDeleteExpense = async (id: string) => {
    if (!confirm("Are you sure you want to permanently delete this expense?"))
      return;
    try {
      await api.delete(`/expenses/${id}`);
      if (viewingExpense?._id === id) setViewingExpense(null);
      fetchExpensesData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to delete expense";
      alert(msg);
    }
  };

  // Filter Logic
  const filteredExpenses = expenses.filter((item) => {
    const propName =
      typeof item.property === "object" && item.property !== null
        ? item.property.name || ""
        : "";

    const matchesSearch =
      item.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (item.paidTo && item.paidTo.toLowerCase().includes(searchTerm.toLowerCase())) ||
      propName.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesCategory = selectCategory === "All" || item.category === selectCategory;
    const matchesStatus = selectStatus === "All" || item.status === selectStatus;

    return matchesSearch && matchesCategory && matchesStatus;
  });

  const totalPages = Math.ceil(filteredExpenses.length / itemsPerPage);

  const startIndex = (currentPage - 1) * itemsPerPage;

  const paginatedExpenses = filteredExpenses.slice(
    startIndex,
    startIndex + itemsPerPage
  );

  // Property name helper
  const getPropertyName = (prop: PropertyRef | string) =>
    typeof prop === "object" && prop !== null ? prop.name || "General" : "General";

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-4 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-3xl">
            Expense Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Track building electricity bills, maintenance, repairs, and all other expenses in one place.
          </p>
        </div>

        <Button
          onClick={handleOpenCreateModel}
          className="inline-flex cursor-pointer items-center gap-2 bg-indigo-600 text-white shadow-xs hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Add New Expense
        </Button>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs transition hover:shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Total Expenses</span>
            <div className="rounded-lg bg-indigo-50 p-2 text-indigo-600">
              <IndianRupee className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            ₹{summary ? summary.totalExpenses.toLocaleString("en-IN") : 0}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Total {summary?.totalCount || expenses.length} Expenses Records
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs transition hover:shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">This Month Expenses</span>
            <div className="rounded-lg bg-emerald-50 p-2 text-emerald-600">
              <Calendar className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-600">
            ₹{summary ? summary.thisMonthExpenses.toLocaleString("en-IN") : 0}
          </div>
          <p className="mt-1 text-xs text-slate-500">Actual expenses for the current month</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs transition hover:shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Pending Bills</span>
            <div className="rounded-lg bg-amber-50 p-2 text-amber-600">
              <Clock className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-600">
            ₹{summary ? summary.pendingAmount.toLocaleString("en-IN") : 0}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {summary?.pendingCount || 0} bills pending payment
          </p>
        </div>
      </div>

      {/* Search and Filters Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="relative min-w-0 flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by expense title, property, or payee..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
            className="h-10 w-full rounded-lg border border-slate-200 pl-9 pr-4 text-sm outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
          />
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <select
            value={selectCategory}
            onChange={(e) => setSelectCategory(e.target.value)}
            className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-indigo-500"
          >
            <option value="All">All Categories</option>
            <option value="Maintenance">Maintenance</option>
            <option value="Utilities">Utilities</option>
            <option value="Security">Security</option>
            <option value="Taxes">Taxes</option>
            <option value="Insurance">Insurance</option>
            <option value="Supplies">Supplies</option>
            <option value="Other">Other</option>
          </select>

          <select
            value={selectStatus}
            onChange={(e) => setSelectStatus(e.target.value)}
            className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-indigo-500"
          >
            <option value="All">All</option>
            <option value="Paid">Paid</option>
            <option value="Pending">Pending</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {loading ? (
          <div className="flex flex-col items-center justify-center p-12 text-slate-500">
            <div className="mb-3 h-8 w-8 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
            <p>Loading Expenses...</p>
          </div>
        ) : error ? (
          <div className="p-8 text-center text-red-600">
            <AlertCircle className="mx-auto mb-2 h-8 w-8" />
            <p>Failed to load data: {error}</p>
            <Button
              onClick={fetchExpensesData}
              variant="outline"
              className="mt-3 cursor-pointer"
            >
              Please try again!
            </Button>
          </div>
        ) : filteredExpenses.length === 0 ? (
          <div className="p-12 text-center text-slate-500">
            <Receipt className="mx-auto mb-2 h-12 w-12 text-slate-300" />
            <h3 className="text-sm font-semibold text-slate-700">No Expenses Found</h3>
            <p className="mt-1 text-sm text-slate-500">
              No expense records match your search or filters.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-600">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/75 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  <th className="px-4 py-3">Expense Name</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Property</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Payment Method</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedExpenses.map((item) => {
                  const propName = getPropertyName(item.property);
                  return (
                    <tr
                      key={item._id}
                      onClick={() => setViewingExpense(item)}
                      className="cursor-pointer hover:bg-indigo-50/40 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{item.title}</div>
                        {/* {item.paidTo && (
                          <div className="text-xs text-slate-500 mt-0.5">
                            <span className="font-medium">{item.paidTo}</span>
                          </div>
                        )} */}
                      </td>

                      <td className="px-4 py-3">
                        <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700">
                          {item.category}
                        </span>
                      </td>

                      <td className="px-4 py-3">
                        <div className="inline-flex items-center gap-1.5 text-slate-800">
                          <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="font-medium">{propName}</span>
                        </div>
                      </td>

                      <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                        {new Date(item.date).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </td>

                      <td className="px-4 py-3 font-bold text-slate-900 whitespace-nowrap">
                        ₹{item.amount.toLocaleString("en-IN")}
                      </td>

                      <td className="px-4 py-3 text-slate-600">
                        <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700">
                          {item.paymentMethod}
                        </span>
                      </td>

                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleStatus(item);
                          }}
                          title="Click to change status"
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[10px] font-semibold shadow-sm transition-all duration-200 hover:shadow-md active:scale-95 cursor-pointer ${item.status === "Paid"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            : "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100"
                            }`}
                        >
                          {item.status === "Paid" ? (
                            <>
                              <CheckCircle2 className="h-3 w-3" />
                              Paid
                            </>
                          ) : (
                            <>
                              <Clock className="h-3 w-3" />
                              Pending
                            </>
                          )}
                        </button>
                      </td>

                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenEditModel(item);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-medium text-indigo-600 transition hover:bg-indigo-100 cursor-pointer"
                            title="Edit Expense"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteExpense(item._id);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-600 transition hover:bg-red-100 cursor-pointer"
                            title="Delete Expense"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>

            </table>
            {totalPages > 0 && (
              <div className="flex flex-col gap-3 border-t border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">

                {/* Rows Per Page */}
                <div className="flex items-center gap-2">
                  <span className="text-sm text-slate-500">
                    Rows per page:
                  </span>

                  <select
                    value={itemsPerPage}
                    onChange={(e) => {
                      setItemsPerPage(Number(e.target.value));
                      setCurrentPage(1);
                    }}
                    className="h-9 rounded-md border border-slate-200 bg-white px-2 text-sm outline-none focus:border-indigo-500"
                  >
                    <option value={5}>5</option>
                    <option value={10}>10</option>
                    <option value={20}>20</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                  </select>
                </div>

                {/* Showing Records */}
                <p className="text-sm text-slate-500">
                  Showing {startIndex + 1} to{" "}
                  {Math.min(startIndex + itemsPerPage, filteredExpenses.length)} of{" "}
                  {filteredExpenses.length} expenses
                </p>

                {/* Pagination */}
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
                            currentPage === 1
                              ? "pointer-events-none opacity-50"
                              : "cursor-pointer"
                          }
                        />
                      </PaginationItem>

                      {Array.from({ length: totalPages }, (_, i) => (
                        <PaginationItem key={i}>
                          <PaginationLink
                            href="#"
                            isActive={currentPage === i + 1}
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
                              Math.min(prev + 1, totalPages)
                            );
                          }}
                          className={
                            currentPage === totalPages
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
        )}
      </div>

      {/* =================== View Expense Detail Dialog =================== */}
      <Dialog open={!!viewingExpense} onOpenChange={(open) => { if (!open) setViewingExpense(null); }}>
        <DialogContent className="sm:max-w-md bg-white rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-slate-900">
              Expense Details
            </DialogTitle>
            <DialogDescription>
              Full information about this expense record.
            </DialogDescription>
          </DialogHeader>

          {viewingExpense && (
            <div className="space-y-4 py-2">
              {/* Title */}
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Title</p>
                <p className="mt-0.5 font-semibold text-slate-900">{viewingExpense.title}</p>
              </div>

              {/* Amount & Status */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Amount</p>
                  <p className="mt-0.5 text-lg font-bold text-slate-900">
                    ₹{viewingExpense.amount.toLocaleString("en-IN")}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Status</p>
                  <span
                    className={`mt-0.5 inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${viewingExpense.status === "Paid"
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-amber-50 text-amber-700"
                      }`}
                  >
                    {viewingExpense.status}
                  </span>
                </div>
              </div>

              {/* Category & Property */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Category</p>
                  <p className="mt-0.5 text-sm text-slate-700">{viewingExpense.category}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Property</p>
                  <p className="mt-0.5 text-sm text-slate-700">
                    {getPropertyName(viewingExpense.property)}
                  </p>
                </div>
              </div>

              {/* Date & Payment Method */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Date</p>
                  <p className="mt-0.5 text-sm text-slate-700">
                    {new Date(viewingExpense.date).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Payment Method</p>
                  <p className="mt-0.5 text-sm text-slate-700">{viewingExpense.paymentMethod}</p>
                </div>
              </div>

              {/* Paid To */}
              {viewingExpense.paidTo && (
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Paid To</p>
                  <p className="mt-0.5 text-sm text-slate-700">{viewingExpense.paidTo}</p>
                </div>
              )}

              {/* Notes */}
              {viewingExpense.notes && (
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Notes</p>
                  <p className="mt-0.5 whitespace-pre-wrap text-sm text-slate-600">
                    {viewingExpense.notes}
                  </p>
                </div>
              )}

              {/* Created At */}
              {viewingExpense.createdAt && (
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Created</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {new Date(viewingExpense.createdAt).toLocaleString("en-IN")}
                  </p>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* =================== Create/Edit Expense Modal =================== */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto border-0 bg-white p-0 shadow-2xl rounded-2xl">
          <DialogHeader className="border-none bg-slate-50/80 px-6 py-5">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600">
                <Receipt size={22} />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold text-slate-900">
                  {editingExpense ? "Edit Expense" : "Add New Expense"}
                </DialogTitle>
                <DialogDescription className="mt-1 text-xs text-slate-500">
                  {editingExpense
                    ? "Update the expense details and save changes."
                    : "Fill in the expense details."}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <form onSubmit={handleSubmitExpenses} className="space-y-5 px-6 py-5">
            {/* Expense Title */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">
                Expense Title / Description *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Water Pump Repair, Electricity Bill"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 text-sm text-slate-800 outline-none transition-all placeholder:text-slate-400 hover:border-slate-300 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10"
              />
            </div>

            {/* Amount and Date */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Amount (₹) *</label>
                <div className="relative">
                  <IndianRupee
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="number"
                    required
                    min="1"
                    placeholder="e.g. 4500"
                    value={formData.amount}
                    onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-9 pr-3 text-sm text-slate-800 outline-none transition-all placeholder:text-slate-400 hover:border-slate-300 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Date</label>
                <div className="relative">
                  <Calendar
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="date"
                    value={formData.date}
                    onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-10 pr-3 text-sm text-slate-700 outline-none transition-all hover:border-slate-300 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10"
                  />
                </div>
              </div>
            </div>

            {/* Category and Property */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Category *</label>
                <select
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                  className="h-11 w-full cursor-pointer rounded-xl border border-slate-200 bg-slate-50/50 px-3 text-sm text-slate-700 outline-none transition-all hover:border-slate-300 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10"
                >
                  <option value="Maintenance">Maintenance</option>
                  <option value="Utilities">Utilities</option>
                  <option value="Security">Security</option>
                  <option value="Housekeeping">Housekeeping</option>
                  <option value="Taxes">Taxes</option>
                  <option value="Insurance">Insurance</option>
                  <option value="Supplies">Supplies</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Property *</label>
                <select
                  value={formData.property}
                  onChange={(e) => setFormData({ ...formData, property: e.target.value })}
                  className="h-11 w-full cursor-pointer rounded-xl border border-slate-200 bg-slate-50/50 px-3 text-sm text-slate-700 outline-none transition-all hover:border-slate-300 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10"
                >
                  {properties.length === 0 ? (
                    <option value="">No properties found</option>
                  ) : (
                    properties.map((p) => (
                      <option key={p._id} value={p._id}>
                        {p.name} {p.location ? `- ${p.location}` : ""}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            {/* Payment Method and Status */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Payment Method</label>
                <select
                  value={formData.paymentMethod}
                  onChange={(e) => setFormData({ ...formData, paymentMethod: e.target.value })}
                  className="h-11 w-full cursor-pointer rounded-xl border border-slate-200 bg-slate-50/50 px-3 text-sm text-slate-700 outline-none transition-all hover:border-slate-300 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10"
                >
                  <option value="UPI">UPI</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Cash">Cash</option>
                  <option value="Cheque">Cheque</option>
                  <option value="Card">Card</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Status</label>
                <select
                  value={formData.status}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      status: e.target.value as "Paid" | "Pending",
                    })
                  }
                  className={`h-11 w-full cursor-pointer rounded-xl border px-3 text-sm font-medium outline-none transition-all focus:ring-4 ${formData.status === "Paid"
                    ? "border-emerald-200 bg-emerald-50/50 text-emerald-700 focus:border-emerald-500 focus:ring-emerald-500/10"
                    : "border-amber-200 bg-amber-50/50 text-amber-700 focus:border-amber-500 focus:ring-amber-500/10"
                    }`}
                >
                  <option value="Paid">Paid</option>
                  <option value="Pending">Pending</option>
                </select>
              </div>
            </div>

            {/* Paid To */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Paid To (Vendor / Person)</label>
              <input
                type="text"
                placeholder="e.g. Ramesh Electrician"
                value={formData.paidTo}
                onChange={(e) => setFormData({ ...formData, paidTo: e.target.value })}
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 text-sm text-slate-800 outline-none transition-all placeholder:text-slate-400 hover:border-slate-300 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10"
              />
            </div>

            {/* Notes */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">
                Notes <span className="font-normal text-slate-400">(Optional)</span>
              </label>
              <textarea
                rows={3}
                placeholder="e.g. Motor warranty 3 months..."
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 text-sm text-slate-800 outline-none transition-all placeholder:text-slate-400 hover:border-slate-300 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10"
              />
            </div>

            {/* Footer */}
            <DialogFooter className="flex flex-row justify-end gap-2 border-none pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsModalOpen(false)}
                className="h-10 rounded-xl border-slate-200 px-5 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submitting}
                className="h-10 rounded-xl bg-indigo-600 px-6 text-sm font-semibold text-white shadow-sm transition-all hover:bg-indigo-700 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting
                  ? "Saving..."
                  : editingExpense
                    ? "Update Expense"
                    : "Save Expense"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div >
  );
}