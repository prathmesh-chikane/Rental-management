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
    // State
    tenants: [],
    loading: false,

    // Actions
    setTenants: (tenants) => set({ tenants }),

    addTenant: (tenant) =>
        set((state) => ({
            tenants: [...state.tenants, tenant],
        })),

    updateTenant: (id, updatedTenant) =>
        set((state) => ({
            tenants: state.tenants.map((tenant) =>
                tenant.id === id
                    ? { ...tenant, ...updatedTenant }
                    : tenant
            ),
        })),

    deleteTenant: (id) =>
        set((state) => ({
            tenants: state.tenants.filter(
                (tenant) => tenant.id !== id
            ),
        })),
}));