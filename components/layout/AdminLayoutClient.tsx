// हा React Component आहे: UI चा विशिष्ट भाग (Form, Modal, Layout, Chart इ.) दाखवतो.

"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Sidebar from "@/components/layout/Sidebar";
import Topbar from "@/components/layout/Topbar";
import { SidebarProvider } from "@/components/ui/sidebar";

export default function AdminLayoutClient({
    children,
}: {
    children: React.ReactNode;
}) {
    const router = useRouter();
    const [authorized, setAuthorized] = useState(false);

    useEffect(() => {
        const token = localStorage.getItem("access_token");

        if (!token) {
            router.replace("/login");
            return;
        }

        try {
            const rawUser = localStorage.getItem("user");
            const parsedUser = rawUser ? JSON.parse(rawUser) : null;
            if (parsedUser?.role === "tenant") {
                router.replace("/tenant-dashboard");
                return;
            }
        } catch {
            // ignore JSON parse error
        }

        void Promise.resolve().then(() => setAuthorized(true));
    }, [router]);

    return (
        <SidebarProvider>
            <div className={authorized ? "flex min-h-screen w-full bg-[#f3f4f6] text-slate-900" : "hidden"}>
                <Sidebar />

                <div className="flex min-w-0 flex-1 flex-col">
                    <Topbar />

                    <main className="min-w-0 flex-1 overflow-y-auto bg-[#f3f4f6] p-3 sm:p-4 md:p-6">
                        {children}
                    </main>
                </div>
            </div>
        </SidebarProvider>
    );
}
