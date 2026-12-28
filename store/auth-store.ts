
import { create } from "zustand";

export type User = {
    id?: string;
    _id?: string;
    name?: string;
    email?: string;
    role?: string;
    permissions?: string[];
};

type AuthStore = {
    user: User | null;
    setUser: (user: User) => void;
    logout: () => void;
};

export const useAuthStore = create<AuthStore>((set) => ({
    user: null,

    setUser: (user) => set({ user }),

    logout: () => set({ user: null }),
}));
