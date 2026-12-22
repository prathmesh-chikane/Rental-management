// हा Zustand Store आहे: Frontend मध्ये ग्लोबल स्टेट (डेटा) साठवण्यासाठी आणि अपडेट करण्यासाठी वापरला जातो.
import { create } from "zustand";
import { api } from "@/lib/api-client";

export interface TenantPortalProperty {
  name?: string;
  location?: string;
  image?: string;
  tags?: string[];
  managerName?: string;
  rent?: number;
}

export interface TenantPortalTenant {
  id?: string;
  _id?: string;
  userId?: string;
  name?: string;
  email?: string;
  phone?: string;
  emergencyContact?: string;
  propertyName?: string;
  unit?: string;
  wing?: string;
  monthlyRent?: number;
  securityDeposit?: number;
  moveInDate?: string;
  leaseEndDate?: string;
  aadhaarNumber?: string;
  policeVerification?: string;
  status?: string;
  notes?: string;
}

export interface TenantPortalPayment {
  id?: string;
  _id?: string;
  tenantId?: string;
  tenantName?: string;
  receiptNo?: string;
  propertyName?: string;
  unit?: string;
  amount?: number;
  paymentMethod?: string;
  reference?: string;
  date?: string;
  status?: string;
}

export interface TenantPortalLease {
  id?: string;
  _id?: string;
  tenantId?: string;
  leaseNumber?: string;
  tenantName?: string;
  propertyName?: string;
  unit?: string;
  startDate?: string;
  endDate?: string;
  monthlyRent?: number;
  deposit?: number;
  rentDueDay?: number;
  status?: string;
  documentUrl?: string;
  terms?: string;
}

export interface TenantPortalDocument {
  id?: string;
  _id?: string;
  title: string;
  category?: string;
  tenantName?: string;
  fileName?: string;
  fileType?: string;
  fileUrl: string;
  expiryDate?: string;
  status?: string;
  notes?: string;
  createdAt?: string;
}

export interface TenantPortalState {
  tenant: TenantPortalTenant | null;
  property: TenantPortalProperty | null;
  payments: TenantPortalPayment[];
  lease: TenantPortalLease | null;
  documents: TenantPortalDocument[];
  loading: boolean;
  error: string | null;
  fetchPortalData: (force?: boolean) => Promise<void>;
}

function toArray<T>(result: PromiseSettledResult<unknown>): T[] {
  if (result.status !== "fulfilled") return [];

  if (Array.isArray(result.value)) {
    return result.value as T[];
  }

  if (
    typeof result.value === "object" &&
    result.value !== null &&
    "data" in result.value &&
    Array.isArray(result.value.data)
  ) {
    return result.value.data as T[];
  }

  return [];
}

export const useTenantPortalStore = create<TenantPortalState>((set, get) => ({
  tenant: null,
  property: null,
  payments: [],
  lease: null,
  documents: [],
  loading: false,
  error: null,

  fetchPortalData: async (force = false) => {
    if (get().tenant && !force) return;
    set({ loading: true, error: null });

    try {
      const rawUser =
        typeof window !== "undefined"
          ? localStorage.getItem("user")
          : null;
      const user = rawUser ? JSON.parse(rawUser) : {};
      const name = (user.name || "").trim().toLowerCase();
      const email = (user.email || "").trim().toLowerCase();

      const [tenantResponse, propertyResponse, paymentResponse, leaseResponse, documentResponse] =
        await Promise.allSettled([
          api.get<unknown>("/tenants"),
          api.get<unknown>("/properties"),
          api.get<unknown>("/rent-payments"),
          api.get<unknown>("/leases"),
          api.get<unknown>("/documents"),
        ]);

      const tenant =
        toArray<TenantPortalTenant>(tenantResponse).find(
          (item) =>
            (!!user.id &&
              (item.userId === user.id ||
                item.userId === user._id ||
                item.id === user.id ||
                item._id === user.id)) ||
            (email && item.email?.toLowerCase() === email) ||
            (name && item.name?.toLowerCase() === name),
        ) || null;

      const property = tenant
        ? toArray<TenantPortalProperty>(propertyResponse).find(
            (item) =>
              item.name?.toLowerCase() ===
              tenant.propertyName?.toLowerCase(),
          ) || null
        : null;

      const payments = toArray<TenantPortalPayment>(
        paymentResponse,
      ).filter((item) => {
        if (!tenant) return false;

        const tenantId = tenant.id || tenant._id;
        if (
          tenantId &&
          item.tenantId &&
          item.tenantId.toString() === tenantId.toString()
        ) return true;

        const names = new Set(
          [tenant.name, name]
            .map((value) => (value || "").trim().toLowerCase())
            .filter(Boolean),
        );
        const paymentName = item.tenantName?.trim().toLowerCase();
        if (paymentName && names.has(paymentName)) return true;

        const propertyName =
          tenant.propertyName?.trim().toLowerCase();
        const unit = tenant.unit?.trim().toLowerCase();
        return (
          !!propertyName &&
          !!unit &&
          item.propertyName?.trim().toLowerCase() === propertyName &&
          item.unit?.trim().toLowerCase() === unit
        );
      });

      const lease =
        (() => {
          const leases = toArray<TenantPortalLease>(leaseResponse);
          const tenantId = tenant?.id || tenant?._id;
          const tenantNames = new Set(
            [tenant?.name, name].map((value) =>
              (value || "").trim().toLowerCase(),
            ).filter(Boolean),
          );
          const propertyName = tenant?.propertyName?.trim().toLowerCase();
          const unit = tenant?.unit?.trim().toLowerCase();

          return leases.find((item) => {
            const leaseTenantId = item.tenantId?.toString();
            if (
              tenantId &&
              leaseTenantId &&
              leaseTenantId === tenantId.toString()
            ) return true;

            const leaseTenantName =
              item.tenantName?.trim().toLowerCase();
            if (leaseTenantName && tenantNames.has(leaseTenantName)) {
              return true;
            }

            return (
              !!propertyName &&
              !!unit &&
              item.propertyName?.trim().toLowerCase() === propertyName &&
              item.unit?.trim().toLowerCase() === unit
            );
          }) ?? (tenant && leases.length === 1 ? leases[0] : null);
        })();

      const documents = toArray<TenantPortalDocument>(
        documentResponse,
      ).filter(
        (item) =>
          !item.tenantName ||
          item.tenantName?.toLowerCase() === name,
      );

      set({
        tenant,
        property,
        payments,
        lease,
        documents,
        error: null,
      });
    } catch (error) {
      set({
        error:
          error instanceof Error
            ? error.message
            : "Unable to load tenant portal data",
      });
    } finally {
      set({ loading: false });
    }
  },
}));
