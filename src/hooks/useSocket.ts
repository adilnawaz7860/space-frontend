"use client";
import { useEffect, useCallback } from "react";
import { io, Socket } from "socket.io-client";
import { useAuthStore } from "@/hooks/useAuthStore";
import axios from "axios";

let globalSocket: Socket | null = null;
let joinedSpaces: Set<string> = new Set();

// All registered handlers — re-attached on reconnect
const handlers = new Map<string, Set<(...args: any[]) => void>>();

async function getFreshToken(): Promise<string | null> {
  const access = localStorage.getItem("accessToken");
  if (access) {
    try {
      const payload = JSON.parse(atob(access.split(".")[1]));
      if (payload.exp * 1000 > Date.now() + 10000) return access;
    } catch {}
  }
  const refresh = localStorage.getItem("refreshToken");
  if (!refresh) return null;
  try {
    const { data } = await axios.post(
      `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000"}/auth/refresh`,
      { refreshToken: refresh }
    );
    localStorage.setItem("accessToken", data.accessToken);
    useAuthStore.getState().setTokens(data.accessToken, refresh);
    return data.accessToken;
  } catch { return null; }
}

function attachAllHandlers(socket: Socket) {
  handlers.forEach((fns, event) => {
    fns.forEach(fn => {
      socket.off(event, fn);
      socket.on(event, fn);
    });
  });
}

async function getOrCreateSocket(): Promise<Socket> {
  if (globalSocket?.connected) return globalSocket;

  const token = await getFreshToken();
  if (!token) throw new Error("No valid token");

  if (globalSocket) {
    globalSocket.removeAllListeners();
    globalSocket.disconnect();
    globalSocket = null;
  }

  const socket = io(process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:4000", {
    auth: { token },
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1000,
  });

  socket.on("connect", () => {
    console.log("✅ Socket connected:", socket.id);
    // Re-join spaces
    joinedSpaces.forEach(id => socket.emit("join_space", id));
    // Re-attach all handlers after reconnect
    attachAllHandlers(socket);
  });

  socket.on("disconnect", (reason) => {
    if (reason === "io server disconnect") {
      setTimeout(async () => {
        const t = await getFreshToken();
        if (t && globalSocket) { (globalSocket as any).auth = { token: t }; globalSocket.connect(); }
      }, 500);
    }
  });

  socket.on("connect_error", async (err) => {
    if (err?.message === "Unauthorized") {
      const t = await getFreshToken();
      if (t && globalSocket) { (globalSocket as any).auth = { token: t }; setTimeout(() => globalSocket?.connect(), 500); }
    }
  });

  globalSocket = socket;
  return socket;
}

function safeEmit(event: string, ...args: any[]) {
  if (!globalSocket) return;
  if (globalSocket.connected) globalSocket.emit(event, ...args);
  else globalSocket.once("connect", () => globalSocket?.emit(event, ...args));
}

export function useSocket() {
  const { accessToken } = useAuthStore();

  useEffect(() => {
    if (!accessToken) return;
    getOrCreateSocket().catch(console.error);
  }, [accessToken]);

  const joinSpace  = useCallback((id: string) => { joinedSpaces.add(id); safeEmit("join_space", id); }, []);
  const leaveSpace = useCallback((id: string) => { joinedSpaces.delete(id); safeEmit("leave_space", id); }, []);
  const emitRoleChanged  = useCallback((sid: string, uid: string, role: string) => safeEmit("role_changed", { spaceId: sid, targetUserId: uid, role }), []);
  const emitMicChanged   = useCallback((sid: string, uid: string, micOn: boolean) => safeEmit("mic_changed", { spaceId: sid, targetUserId: uid, micOn }), []);
  const emitHandChanged  = useCallback((sid: string, raised: boolean) => safeEmit("hand_changed", { spaceId: sid, handRaised: raised }), []);
  const emitSpaceUpdated = useCallback((sid: string) => safeEmit("space_updated", sid), []);
  const emitSpaceEnded   = useCallback((sid: string) => safeEmit("space_ended", sid), []);

  const on = useCallback((event: string, handler: (...args: any[]) => void) => {
    if (!handlers.has(event)) handlers.set(event, new Set());
    handlers.get(event)!.add(handler);
    console.log(`📡 Registering handler for: ${event}, socket connected: ${globalSocket?.connected}`);

    // Attach to socket if available, or wait
    if (globalSocket?.connected) {
      globalSocket.on(event, handler);
    } else if (globalSocket) {
      // Socket exists but not connected — attach when it connects
      globalSocket.once("connect", () => globalSocket?.on(event, handler));
    } else {
      // Socket not created yet — poll
      const t = setInterval(() => {
        if (globalSocket) {
          clearInterval(t);
          globalSocket.on(event, handler);
        }
      }, 100);
    }

    return () => {
      handlers.get(event)?.delete(handler);
      globalSocket?.off(event, handler);
    };
  }, []);

  return { joinSpace, leaveSpace, emitRoleChanged, emitMicChanged, emitHandChanged, emitSpaceUpdated, emitSpaceEnded, on };
}