// हा React Component आहे: UI चा विशिष्ट भाग (Form, Modal, Layout, Chart इ.) दाखवतो.

"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import Sidebar from "@/components/layout/Sidebar";
import Topbar from "@/components/layout/Topbar";
import { SidebarProvider } from "@/components/ui/sidebar";

export default function AdminLayoutClient({
    children,
}: {
    children: React.ReactNode;
}) {
    const router = useRouter();
    const pathname = usePathname();
    const [authorized, setAuthorized] = useState(false);
    const [denied, setDenied] = useState(false);
    const [firstAllowed, setFirstAllowed] = useState<string | null>(null);

    useEffect(() => {
        const token = localStorage.getItem("access_token");

        if (!token) {
            router.replace("/login");
            return;
        }

        let isRestricted = false;
        let fallbackRoute: string | null = null;

        try {
            const rawUser = localStorage.getItem("user");
            const parsedUser = rawUser
                ? (JSON.parse(rawUser) as { role?: string; permissions?: string[] })
                : null;
            if (parsedUser?.role === "tenant") {
                router.replace("/tenant-dashboard");
                return;
            }
            if (parsedUser?.role === "admin" && Array.isArray(parsedUser.permissions)) {
                const segment = pathname.split("/").filter(Boolean)[0] || "dashboard";
                if (!parsedUser.permissions.includes(segment)) {
                    isRestricted = true;
                    fallbackRoute = parsedUser.permissions[0] ? `/${parsedUser.permissions[0]}` : null;
                }
            }
        } catch {
            // ignore JSON parse error
        }

        void Promise.resolve().then(() => {
            setDenied(isRestricted);
            setFirstAllowed(fallbackRoute);
            setAuthorized(true);
        });
    }, [router, pathname]);

    return (
        <SidebarProvider>
            <div className={authorized ? "flex min-h-screen w-full bg-[#f3f4f6] text-slate-900" : "hidden"}>
                <Sidebar />

                <div className="flex min-w-0 flex-1 flex-col">
                    <Topbar />

                    <main className="min-w-0 flex-1 overflow-y-auto bg-[#f3f4f6] p-3 sm:p-4 md:p-6">
                        {denied ? (
                            <div className="mx-auto mt-16 max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
                                <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-200/70">
                                    <ShieldAlert className="h-6 w-6" aria-hidden="true" />
                                </span>
                                <h1 className="mt-4 text-lg font-semibold text-slate-900">Access restricted</h1>
                                <p className="mt-1.5 text-sm text-slate-500">
                                    Your account does not have permission to view this section. Contact the Super Admin to request access.
                                </p>
                                {firstAllowed && (
                                    <button
                                        type="button"
                                        onClick={() => router.replace(firstAllowed)}
                                        className="mt-5 inline-flex h-9 items-center justify-center rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white shadow-xs transition hover:bg-indigo-700"
                                    >
                                        Go to allowed page
                                    </button>
                                )}
                            </div>
                        ) : (
                            children
                        )}
                    </main>
                </div>
            </div>
        </SidebarProvider>
    );
}
