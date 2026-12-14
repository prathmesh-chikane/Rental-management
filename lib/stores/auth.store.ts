// हा Zustand Store आहे: Frontend मध्ये ग्लोबल स्टेट (डेटा) साठवण्यासाठी आणि अपडेट करण्यासाठी वापरला जातो.
import { create } from "zustand";

export type User = {
  id?: string;
  _id?: string;
  name?: string;
  email?: string;
  role?: string;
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
