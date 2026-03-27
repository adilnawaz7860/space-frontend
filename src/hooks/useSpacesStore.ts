"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { Space } from "@/types";
import { spacesApi } from "@/lib/api";

interface SpacesStore {
  spaces: Space[];
  activeSpace: Space | null;
  activeSpaceId: string | null; // persisted — used to rejoin after refresh
  livekitToken: string | null;
  livekitUrl: string | null;
  loading: boolean;
  error: string | null;

  fetchSpaces: () => Promise<void>;
  createSpace: (data: { title: string; topic: string; inviteOnly: boolean; recordingEnabled: boolean }) => Promise<Space>;
  joinSpace: (id: string) => Promise<"joined" | "invite_only">;
  rejoinSpace: (id: string) => Promise<void>; // rejoin with existing role after refresh
  leaveSpace: (id: string) => Promise<void>;  // soft leave (keeps speaker role)
  leaveSpaceHard: (id: string) => Promise<void>; // explicit leave (removes role)
  endSpace: (id: string) => Promise<void>;
  fetchToken: (id: string) => Promise<void>;
  setActiveSpace: (space: Space | null) => void;
  updateActiveSpace: (space: Space) => void;
  clearRoom: () => void;

  inviteUser: (spaceId: string, userId: string) => Promise<void>;
  approveRequest: (spaceId: string, requestId: string) => Promise<void>;
  denyRequest: (spaceId: string, requestId: string) => Promise<void>;
  setRole: (spaceId: string, userId: string, role: string) => Promise<void>;
  setMic: (spaceId: string, userId: string, micOn: boolean) => Promise<void>;
  toggleHand: (spaceId: string) => Promise<void>;
}

export const useSpacesStore = create<SpacesStore>()(
  persist(
    (set, get) => ({
      spaces: [],
      activeSpace: null,
      activeSpaceId: null,
      livekitToken: null,
      livekitUrl: null,
      loading: false,
      error: null,

      fetchSpaces: async () => {
        set({ loading: true, error: null });
        try {
          const { data } = await spacesApi.list();
          set({ spaces: data.spaces, loading: false });
        } catch {
          set({ error: "Failed to load spaces", loading: false });
        }
      },

      createSpace: async (formData) => {
        const { data } = await spacesApi.create(formData);
        set((s) => ({
          spaces: [data.space, ...s.spaces],
          activeSpaceId: data.space._id,
        }));
        return data.space;
      },

      joinSpace: async (id) => {
        try {
          await spacesApi.join(id);
          const { data } = await spacesApi.get(id);
          set({ activeSpace: data.space, activeSpaceId: id });
          return "joined";
        } catch (err: any) {
          if (err.response?.data?.error === "invite_only") return "invite_only";
          throw err;
        }
      },

      // Rejoin with existing role — used on refresh
      rejoinSpace: async (id) => {
        try {
          const { data } = await spacesApi.get(id);
          if (data.space.status !== "live") {
            set({ activeSpace: null, activeSpaceId: null, livekitToken: null, livekitUrl: null });
            return;
          }
          set({ activeSpace: data.space, activeSpaceId: id });
        } catch (err: any) {
          if (err?.response?.status === 404) {
            // Space no longer exists
            set({ activeSpace: null, activeSpaceId: null, livekitToken: null, livekitUrl: null });
          }
          // For 401 (expired token) or network errors, keep activeSpaceId so axios interceptor
          // can refresh the token and the next poll will succeed
        }
      },

      // Soft leave — keeps speaker/cohost role in DB (called on component unmount/refresh)
      leaveSpace: async (id) => {
        try { await spacesApi.leave(id); } catch { /* best effort */ }
        set({ activeSpace: null, livekitToken: null, livekitUrl: null });
        // Don't clear activeSpaceId — keep it so we can rejoin after refresh
      },

      // Hard leave — removes from DB (called when user clicks "Leave" button)
      leaveSpaceHard: async (id) => {
        try { await (spacesApi as any).leaveHard(id); } catch { /* best effort */ }
        set({ activeSpace: null, activeSpaceId: null, livekitToken: null, livekitUrl: null });
      },

      endSpace: async (id) => {
        try { await spacesApi.end(id); } catch { /* best effort */ }
        set((s) => ({
          spaces: s.spaces.filter((sp) => sp._id !== id),
          activeSpace: null,
          activeSpaceId: null,
          livekitToken: null,
          livekitUrl: null,
        }));
      },

      fetchToken: async (id) => {
        const { data } = await spacesApi.getToken(id);
        // Setting a new token causes LiveKitRoom to remount (key=livekitToken)
        // giving the participant a fresh connection with updated permissions
        set({ livekitToken: data.token, livekitUrl: data.livekitUrl });
      },

      setActiveSpace: (space) => set({
        activeSpace: space,
        activeSpaceId: space?._id ?? null,
      }),

      updateActiveSpace: (space) => {
        set((s) => {
          const existing = s.activeSpace;
          const merged = {
            ...space,
            host: (space.host && typeof space.host === "object" && (space.host as any).displayName)
              ? space.host
              : (existing?.host ?? space.host),
            participants: space.participants?.length > 0
              ? space.participants
              : (existing?.participants ?? []),
          };
          return {
            activeSpace: merged,
            spaces: s.spaces.map((sp) => sp._id === space._id ? merged : sp),
          };
        });
      },

      clearRoom: () => set({ activeSpace: null, livekitToken: null, livekitUrl: null }),

      inviteUser: async (spaceId, userId) => {
        await spacesApi.invite(spaceId, userId);
      },

      approveRequest: async (spaceId, requestId) => {
        await spacesApi.approveRequest(spaceId, requestId);
        // Let socket push handle update
      },

      denyRequest: async (spaceId, requestId) => {
        await spacesApi.denyRequest(spaceId, requestId);
        // Let socket push handle update
      },

      setRole: async (spaceId, userId, role) => {
        await spacesApi.setRole(spaceId, userId, role);
        // Don't fetch here — backend pushSpaceState handles broadcasting
        // to all clients. Fetching here causes double-update + freeze.
      },

      setMic: async (spaceId, userId, micOn) => {
        await spacesApi.setMic(spaceId, userId, micOn);
        set((s) => ({
          activeSpace: s.activeSpace ? {
            ...s.activeSpace,
            participants: s.activeSpace.participants.map((p :  any) =>
              (p.user as any)._id === userId || p.user === userId ? { ...p, micOn } : p
            ),
          } : null,
        }));
      },

      toggleHand: async (spaceId) => {
        await spacesApi.toggleHand(spaceId);
        // Let socket push handle update
      },
    }),
    {
      name: "spaces-store",
      // Only persist the active space ID — not the full space object (too large)
      partialize: (s) => ({ activeSpaceId: s.activeSpaceId }),
    }
  )
);