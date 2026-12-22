"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";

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
            <div role="status" className="grid min-h-screen place-items-center bg-slate-100">
                <div className="flex items-center gap-3 text-sm text-slate-600">
                    <span aria-hidden className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-200 border-t-indigo-600 motion-reduce:animate-none" />
                    Checking access…
                </div>
            </div>
        );
    }

    return <div className="min-h-screen bg-slate-100">{children}</div>;
}