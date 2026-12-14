"use client";
// ही Frontend (Next.js) मधील सहाय्यक/कॉन्फिगरेशन फाइल आहे.

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import TenantSidebar from "@/components/tenant/TenantSidebar";

interface TenantDashboardLayoutProps {
  children: ReactNode;
}

export default function TenantDashboardLayoutClient({
  children,
}: TenantDashboardLayoutProps) {
  const router = useRouter();
  const [authorized, setAuthorized] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem("access_token");
    const rawUser = localStorage.getItem("user");
    if (!token || !rawUser) {
      router.replace("/tenant-login");
      return;
    }
    try {
      const parsed = JSON.parse(rawUser) as { role?: string };
      if (parsed.role && parsed.role !== "tenant") {
        router.replace("/dashboard");
        return;
      }
      void Promise.resolve().then(() => setAuthorized(true));
    } catch {
      router.replace("/tenant-login");
    }
  }, [router]);

  return (
    <div className={!authorized ? "opacity-0 pointer-events-none" : ""}>
      <TenantSidebar />
      {children}
    </div>
  );
}
