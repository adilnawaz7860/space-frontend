"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { User } from "@/types";
import { authApi } from "@/lib/api";

interface AuthStore {
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  loading: boolean;

  login: (usernameOrEmail: string, password: string) => Promise<void>;
  register: (data: { username: string; displayName: string; email: string; password: string }) => Promise<void>;
  logout: () => void;
  fetchMe: () => Promise<void>;
  setTokens: (accessToken: string, refreshToken: string) => void;
}


// Ensure _id is always a plain string regardless of what the API returns
function normaliseUser(u: any) {
  return { ...u, _id: u._id?.toString() ?? u.id?.toString() ?? "" };
}

export const useAuthStore = create<AuthStore>()(
  persist(
    (set, get) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      loading: false,

      setTokens: (accessToken, refreshToken) => {
        localStorage.setItem("accessToken", accessToken);
        localStorage.setItem("refreshToken", refreshToken);
        set({ accessToken, refreshToken });
      },

      login: async (usernameOrEmail, password) => {
        set({ loading: true });
        try {
          const { data } = await authApi.login({ usernameOrEmail, password });
          get().setTokens(data.accessToken, data.refreshToken);
          set({ user: normaliseUser(data.user), loading: false });
        } catch (err: any) {
          set({ loading: false });
          throw new Error(err.response?.data?.error || "Login failed");
        }
      },

      register: async (formData) => {
        set({ loading: true });
        try {
          const { data } = await authApi.register(formData);
          get().setTokens(data.accessToken, data.refreshToken);
          set({ user: normaliseUser(data.user), loading: false });
        } catch (err: any) {
          set({ loading: false });
          throw new Error(err.response?.data?.error || "Registration failed");
        }
      },

      logout: () => {
        localStorage.removeItem("accessToken");
        localStorage.removeItem("refreshToken");
        set({ user: null, accessToken: null, refreshToken: null });
      },

      fetchMe: async () => {
        try {
          const { data } = await authApi.me();
          set({ user: normaliseUser(data.user) });
        } catch {
          get().logout();
        }
      },
    }),
    {
      name: "auth-store",
      partialize: (s) => ({ accessToken: s.accessToken, refreshToken: s.refreshToken, user: s.user }),
    }
  )
);
