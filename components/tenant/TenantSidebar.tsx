"use client";
// हा React Component आहे: UI चा विशिष्ट भाग (Form, Modal, Layout, Chart इ.) दाखवतो.

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  ChevronRight,
  CreditCard,
  FileText,
  Home,
  Wrench,
  LayoutDashboard,
  ScrollText,
  UserRound,
} from "lucide-react";
import { useTenantPortalStore } from "@/lib/stores/useTenantPortalStore";

const NAV_ITEMS = [
  { href: "/tenant-dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/tenant-dashboard/payments", label: "Payments", icon: CreditCard },
  { href: "/tenant-dashboard/lease", label: "Lease", icon: ScrollText },
  { href: "/tenant-dashboard/documents", label: "Documents", icon: FileText },
  { href: "/tenant-dashboard/maintenance", label: "Maintenance", icon: Wrench },
  {
    href: "/tenant-dashboard/notification",
    label: "Notifications",
    icon: Bell,
  },
  { href: "/tenant-dashboard/profile", label: "Profile", icon: UserRound },
];

export default function TenantSidebar() {
  const pathname = usePathname();
  const { tenant, lease } = useTenantPortalStore();
  const initial = (tenant?.name?.[0] || "T").toUpperCase();

  const isActive = (href: string) =>
    href === "/tenant-dashboard"
      ? pathname === href
      : pathname.startsWith(href);

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-50 hidden w-64 flex-col overflow-hidden bg-slate-950 text-white lg:flex">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-gradient-to-b from-teal-500/15 to-transparent" />
        <div className="relative flex h-16 items-center gap-2.5 border-b border-white/10 px-5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-teal-400 to-emerald-500 text-slate-950 shadow-lg shadow-teal-500/20">
            <Home className="h-[18px] w-[18px]" />
          </span>
          <div className="leading-tight">
            <p className="text-sm font-semibold text-white">RentalHub</p>
            <p className="text-[11px] text-slate-400">Tenant workspace</p>
          </div>
        </div>

        <nav
          className="relative flex-1 space-y-1 p-3"
          aria-label="Tenant navigation"
        >
          <p className="px-3 pb-2 pt-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">
            Menu
          </p>
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                  active
                    ? "bg-white text-slate-950 shadow-lg shadow-black/20"
                    : "text-slate-400 hover:bg-white/[0.07] hover:text-white"
                }`}
              >
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                    active
                      ? "bg-teal-50 text-teal-700"
                      : "bg-white/[0.06] text-slate-400 group-hover:text-white"
                  }`}
                >
                  <item.icon className="h-[17px] w-[17px]" />
                </span>
                {item.label}
              </Link>
            );
          })}
        </nav>

        <Link
          href="/tenant-dashboard/profile"
          className="relative m-3 flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.06] p-3 transition-colors hover:bg-white/[0.1]"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-400 to-emerald-500 text-sm font-bold text-slate-950">
            {initial}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">
              {tenant?.name ?? "Tenant"}
            </p>
            <p className="truncate text-xs text-slate-400">
              {tenant?.propertyName ?? lease?.propertyName ?? "Tenant profile"}
            </p>
          </div>
          <ChevronRight className="ml-auto h-4 w-4 text-slate-500" />
        </Link>
      </aside>

      {/* Mobile tab bar: scrolls sideways so all items fit */}
      <nav
        className="fixed inset-x-0 bottom-0 z-50 flex overflow-x-auto border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden"
        aria-label="Tenant navigation"
      >
        {NAV_ITEMS.map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex min-w-[4.75rem] flex-1 flex-col items-center gap-1 px-1 py-2.5 text-[11px] font-medium ${
                active ? "text-teal-700" : "text-slate-500"
              }`}
            >
              <item.icon className="h-5 w-5" />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
