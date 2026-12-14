// हे Next.js Layout आहे: या फोल्डरमधील सर्व पानांसाठी समान रचना (Sidebar/Header/Wrapper) पुरवते.
import AdminLayoutClient from "@/components/layout/AdminLayoutClient";

export const instant = false;

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AdminLayoutClient>{children}</AdminLayoutClient>;
}
