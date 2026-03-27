"use client";
import { create } from "zustand";
import { User, FriendRequest } from "@/types";
import { friendsApi } from "@/lib/api";

interface FriendsStore {
  friends: User[];
  requests: FriendRequest[];
  searchResults: User[];
  loading: boolean;

  fetchFriends: () => Promise<void>;
  fetchRequests: () => Promise<void>;
  search: (q: string) => Promise<void>;
  sendRequest: (userId: string) => Promise<void>;
  acceptRequest: (userId: string) => Promise<void>;
  declineRequest: (userId: string) => Promise<void>;
  removeFriend: (userId: string) => Promise<void>;
  clearSearch: () => void;
}

export const useFriendsStore = create<FriendsStore>((set, get) => ({
  friends: [],
  requests: [],
  searchResults: [],
  loading: false,

  fetchFriends: async () => {
    const { data } = await friendsApi.list();
    set({ friends: data.friends });
  },

  fetchRequests: async () => {
    const { data } = await friendsApi.requests();
    set({ requests: data.requests });
  },

  search: async (q) => {
    if (!q.trim()) { set({ searchResults: [] }); return; }
    const { data } = await friendsApi.search(q);
    set({ searchResults: data.users });
  },

  sendRequest: async (userId) => {
    await friendsApi.sendRequest(userId);
  },

  acceptRequest: async (userId) => {
    await friendsApi.accept(userId);
    set((s) => ({
      requests: s.requests.filter((r) => (r.from as any)._id !== userId),
    }));
    await get().fetchFriends();
  },

  declineRequest: async (userId) => {
    await friendsApi.decline(userId);
    set((s) => ({
      requests: s.requests.filter((r) => (r.from as any)._id !== userId),
    }));
  },

  removeFriend: async (userId) => {
    await friendsApi.remove(userId);
    set((s) => ({ friends: s.friends.filter((f) => f._id !== userId) }));
  },

  clearSearch: () => set({ searchResults: [] }),
}));
