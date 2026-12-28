"use client";
// हा React Component आहे: UI चा विशिष्ट भाग (Form, Modal, Layout, Chart इ.) दाखवतो.

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import Image from "next/image";
import {
  House,
  Building2,
  UserCheck,
  UsersRound,
  FileText,
  // ClipboardPlus,
  WalletCards,
  // CircleDollarSign,
  // Receipt,
  Wrench,
  // ListChecks,
  Users,
  // ClipboardCheck,
  FileChartLine,
  Settings,
  BanknoteArrowDown,
  FolderOpen,
  MessageSquare,
  Receipt,
  Lock,
} from "lucide-react";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { useAuthStore } from "@/store/auth-store";

const menuGroups = [
  {
    items: [{ name: "Dashboard", href: "/dashboard", icon: House }],
  },
  {
    title: "PROPERTIES",
    items: [
      { name: "Properties & Units", href: "/properties", icon: Building2 },
      { name: "Tenants", href: "/tenants", icon: UsersRound },
      { name: "Tenant Requests", href: "/tenant-requests", icon: UserCheck },
      { name: "Leases", href: "/leases", icon: FileText },
      { name: "Maintenance", href: "/maintenance", icon: Wrench },
      { name: "Documents", href: "/documents", icon: FolderOpen },
    ],
  },
  {
    title: "PAYMENTS",
    items: [
      { name: "Rent & Payments", href: "/rent-payments", icon: WalletCards },
      { name: "Expenses", href: "/expenses", icon: BanknoteArrowDown },
      { name: "Billing & Invoices", href: "/billing&Invoice", icon: Receipt },
    ],
  },
  {
    title: "REPORTS",
    items: [
      { name: "Reports & Analytics", href: "/reports", icon: FileChartLine },
      { name: "Communication", href: "/communication", icon: MessageSquare },
    ],
  },
  {
    title: "MANAGEMENT",
    items: [
      { name: "Staff & Vendors", href: "/staff-vendors", icon: Users },
      { name: "Settings", href: "/settings", icon: Settings },
    ],
  },
];
export default function AppSidebar() {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();
  const router = useRouter();

  // User name madhun initials generate kar
  const storeUser = useAuthStore((state) => state.user);
  const [storedPerms, setStoredPerms] = useState<string[] | undefined>(undefined);
  const [storedName, setStoredName] = useState<string | undefined>(undefined);

  useEffect(() => {
    void Promise.resolve().then(() => {
      try {
        const raw = localStorage.getItem("user");
        if (!raw) return;
        const parsed = JSON.parse(raw) as { name?: string; permissions?: string[] };
        if (parsed.name) setStoredName(parsed.name);
        if (Array.isArray(parsed.permissions)) setStoredPerms(parsed.permissions);
      } catch {
        // ignore invalid localStorage data
      }
    });
  }, []);

  const permissions = Array.isArray(storeUser?.permissions) ? storeUser.permissions : storedPerms;
  const isAllowed = (href: string) => {
    if (!Array.isArray(permissions)) return true;
    const key = href.replace(/^\//, "");
    return permissions.includes(key);
  };

  const initials = (storeUser?.name || storedName || "Admin")
    .trim()
    .split(/\s+/)
    .map((name) => name[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <Sidebar collapsible="offcanvas" className="bg-[#111827]">
      <SidebarHeader className="border-b border-white/10 bg-[#111827] p-3">
        <div className="flex h-[40px] items-center justify-center">
          <Image
            src="/logo.png"
            alt="BrahmaAstra.ai"
            width={200}
            height={220}
            priority
            className="h-64 w-full object-contain mr-8"
          />
        </div>
      </SidebarHeader>

      <SidebarContent className="bg-[#111827] text-white">
        {menuGroups.map((group) => (
          <SidebarGroup key={group.title || "main"} className="px-3 py-1">
            {group.title && (
              <p className="px-3 pb-2 pt-3 text-xs font-medium text-slate-400">
                {group.title}
              </p>
            )}

            <SidebarMenu>
              {group.items.map((item) => {
                const Icon = item.icon;
                const allowed = isAllowed(item.href);

                const isActive =
                  allowed &&
                  (pathname === item.href ||
                    pathname.startsWith(`${item.href}/`));

                if (!allowed) {
                  return (
                    <SidebarMenuItem key={item.name}>
                      <SidebarMenuButton
                        disabled
                        aria-disabled="true"
                        tooltip={`${item.name} (Restricted)`}
                        title="Restricted by Super Admin"
                        className="h-11 w-full cursor-not-allowed text-base font-semibold text-white opacity-100 hover:bg-transparent hover:text-white disabled:opacity-100"
                      >
                        <Icon className="h-5 w-5" />
                        <span className="flex-1 truncate">{item.name}</span>
                        <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                }

                return (
                  <SidebarMenuItem key={item.name}>
                    <SidebarMenuButton
                      render={
                        <Link
                          href={item.href}
                          onClick={() => setOpenMobile(false)}
                        />
                      }
                      isActive={isActive}
                      tooltip={item.name}
                      className={`
                  h-11 w-full text-base
                  ${isActive
                          ? "bg-gray-600 text-white hover:bg-gray-400 hover:text-white"
                          : "text-slate-300 hover:bg-white/10 hover:text-white"
                        }
                `}
                    >
                      <Icon className="h-5 w-5" />
                      <span>{item.name}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter className="border-t border-white/10 bg-[#111827] p-4">
        <div className="flex items-center gap-3 text-white">
          <button
            type="button"
            onClick={() => router.push("/settings")}
            className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-violet-400 text-sm font-bold text-violet-300 transition-all duration-200 hover:bg-violet-500/20 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
            aria-label="Open settings">
            {initials}
          </button>
          <div>
            <p className="text-sm font-medium">My Account</p>
            <p className="text-xs text-slate-400">Property manager</p>
          </div>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
