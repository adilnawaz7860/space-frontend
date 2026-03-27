"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/hooks/useAuthStore";

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const { user, accessToken, fetchMe } = useAuthStore();
  const router = useRouter();
  // Track whether Zustand has finished rehydrating from localStorage
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    // Zustand persist rehydrates synchronously on first render in the browser,
    // but the component renders once before that. Wait one tick.
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return; // don't do anything until rehydration is done

    if (!accessToken) {
      router.replace("/auth/login");
      return;
    }

    // Token exists but user object missing — refetch from API
    if (!user) {
      fetchMe();
    }
  }, [hydrated, accessToken, user]);

  // Still waiting for localStorage to load — show spinner, never redirect yet
  if (!hydrated) {
    return <Spinner />;
  }

  // Hydrated, no token → redirect is in flight
  if (!accessToken) {
    return <Spinner />;
  }

  // Token present but user not loaded yet
  if (!user) {
    return <Spinner />;
  }

  return <>{children}</>;
}

function Spinner() {
  return (
    <div className="min-h-screen bg-zinc-950 flex items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 rounded-full border-2 border-violet-500 border-t-transparent animate-spin" />
        <p className="text-zinc-500 text-sm">Loading...</p>
      </div>
    </div>
  );
}
