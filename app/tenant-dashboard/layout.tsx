// हे Next.js Layout आहे: या फोल्डरमधील सर्व पानांसाठी समान रचना (Sidebar/Header/Wrapper) पुरवते.
import TenantDashboardLayoutClient from "./TenantDashboardLayoutClient";

export const instant = false;

export default function TenantDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <TenantDashboardLayoutClient>{children}</TenantDashboardLayoutClient>;
}
