// हा Zustand Store आहे: Frontend मध्ये ग्लोबल स्टेट (डेटा) साठवण्यासाठी आणि अपडेट करण्यासाठी वापरला जातो.
import { create } from "zustand";

export interface Tenant {
  id: string;
  name: string;
  email: string;
  phone: string;
  status: string;
}

interface TenantStore {
  tenants: Tenant[];
  loading: boolean;

  setTenants: (tenants: Tenant[]) => void;
  addTenant: (tenant: Tenant) => void;
  updateTenant: (id: string, updatedTenant: Partial<Tenant>) => void;
  deleteTenant: (id: string) => void;
}

export const useTenantStore = create<TenantStore>((set) => ({
  tenants: [],
  loading: false,

  setTenants: (tenants) => set({ tenants }),

  addTenant: (tenant) =>
    set((state) => ({
      tenants: [...state.tenants, tenant],
    })),

  updateTenant: (id, updatedTenant) =>
    set((state) => ({
      tenants: state.tenants.map((tenant) =>
        tenant.id === id ? { ...tenant, ...updatedTenant } : tenant,
      ),
    })),

  deleteTenant: (id) =>
    set((state) => ({
      tenants: state.tenants.filter((tenant) => tenant.id !== id),
    })),
}));
