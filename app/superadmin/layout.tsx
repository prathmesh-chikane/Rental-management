"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";

export default function SuperAdminLayout({ children }: { children: ReactNode }) {
    const router = useRouter();
    const [allowed, setAllowed] = useState(false);

    useEffect(() => {
        const token = localStorage.getItem("access_token");
        const rawUser = localStorage.getItem("user");
        if (!token || !rawUser) {
            router.replace("/login");
            return;
        }
        try {
            const user = JSON.parse(rawUser) as { role?: string };
            if (user.role !== "superadmin") {
                router.replace(user.role === "tenant" ? "/tenant-dashboard" : "/dashboard");
                return;
            }
            void Promise.resolve().then(() => setAllowed(true));
        } catch {
            router.replace("/login");
        }
    }, [router]);

    // Don't mount children until the check passes, so their API calls never fire early.
    if (!allowed) {
        return (
            <div role="status" className="grid min-h-screen place-items-center bg-[#FAFAFB] px-4">
                <div className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white px-5 py-3.5 text-sm font-medium text-slate-600 shadow-xs">
                    <span className="grid h-7 w-7 place-items-center rounded-lg bg-indigo-50 text-indigo-600">
                        <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span
                        aria-hidden="true"
                        className="h-4 w-4 animate-spin rounded-full border-2 border-indigo-200 border-t-indigo-600 motion-reduce:animate-none"
                    />
                    <span>Verifying access…</span>
                </div>
            </div>
        );
    }

    return <div className="min-h-screen bg-[#FAFAFB] text-slate-900 antialiased">{children}</div>;
}
