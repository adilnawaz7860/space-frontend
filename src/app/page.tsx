"use client";
import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Plus, Search, Waves, Bell, Users, LogOut, Loader2, Lock, Radio, Clock } from "lucide-react";
import Link from "next/link";
import { useSpacesStore } from "@/hooks/useSpacesStore";
import { useAuthStore } from "@/hooks/useAuthStore";
import { useFriendsStore } from "@/hooks/useFriendsStore";
import { useSocket } from "@/hooks/useSocket";
import { SpaceRoom } from "@/components/spaces/SpaceRoom";
import { CreateSpaceModal } from "@/components/spaces/CreateSpaceModal";
import { RequestToJoinModal } from "@/components/spaces/RequestToJoinModal";
import { Avatar } from "@/components/spaces/Avatar";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { Space } from "@/types";
import { cn, getInitials, stringToColor, formatDistanceToNow, getUserId, getDisplayName } from "@/lib/utils";

function SpaceCard({ space, onJoin, index }: { space: Space; onJoin: (s: Space) => void; index: number }) {
  const onStage = space.participants.filter((p) => ["host", "cohost", "speaker"].includes(p.role));
  const totalCount = space.participants.length;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.07 }}
      onClick={() => onJoin(space)}
      className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 hover:border-zinc-600 transition-all cursor-pointer group"
    >
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex flex-wrap gap-2">
          <span className="flex items-center gap-1.5 text-xs font-medium bg-red-500/10 text-red-400 border border-red-500/20 rounded-full px-2.5 py-1">
            <span className="relative flex h-1.5 w-1.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-red-500" />
            </span>
            Live
          </span>
          {space.inviteOnly && (
            <span className="flex items-center gap-1 text-xs bg-violet-500/10 text-violet-400 border border-violet-500/20 rounded-full px-2.5 py-1">
              <Lock className="w-3 h-3" /> Invite only
            </span>
          )}
          {space.recordingEnabled && (
            <span className="flex items-center gap-1 text-xs bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded-full px-2.5 py-1">
              <Radio className="w-3 h-3" /> Recording
            </span>
          )}
        </div>
        <span className="flex items-center gap-1 text-xs text-zinc-500 shrink-0">
          <Clock className="w-3 h-3" />{formatDistanceToNow(space.startedAt)}
        </span>
      </div>

      <h3 className="text-white font-semibold text-[15px] leading-snug mb-1 group-hover:text-violet-300 transition-colors">{space.title}</h3>
      {space.topic && <p className="text-zinc-500 text-sm leading-relaxed mb-4 line-clamp-2">{space.topic}</p>}

      <div className="flex items-center gap-3 mb-3">
        <div className="flex -space-x-2">
          {onStage.slice(0, 5).map((p, i) => {
            const color = stringToColor(getUserId(p.user));
            return (
              <div key={getUserId(p.user)} style={{ zIndex: 10 - i }}>
                <Avatar initials={getInitials(getDisplayName(p.user))} color={color} size="sm"
                  className="ring-2 ring-zinc-900" />
              </div>
            );
          })}
        </div>
        <div>
          <p className="text-xs font-medium text-zinc-300">{getDisplayName(space.host)}</p>
          <p className="text-[11px] text-zinc-600">{onStage.length - 1 > 0 ? `+${onStage.length - 1} on stage` : "host"}</p>
        </div>
      </div>

      <div className="flex items-center gap-4 border-t border-zinc-800 pt-3">
        <span className="flex items-center gap-1.5 text-xs text-zinc-500">
          <Users className="w-3.5 h-3.5" />{totalCount}
        </span>
      </div>
    </motion.div>
  );
}

export default function Home() {
  const { spaces, activeSpace, activeSpaceId, fetchSpaces, joinSpace, rejoinSpace, setActiveSpace, createSpace, leaveSpace, leaveSpaceHard, endSpace } = useSpacesStore();
  const { user, logout } = useAuthStore();
  const { fetchRequests, fetchFriends, requests } = useFriendsStore();
  const { on } = useSocket();

  const [createOpen, setCreateOpen] = useState(false);
  const [rejoining, setRejoining] = useState(false);
  const [requestSpace, setRequestSpace] = useState<Space | null>(null);
  const [query, setQuery] = useState("");
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [inviteNotif, setInviteNotif] = useState<{spaceId: string; spaceTitle: string; host: any} | null>(null);

  // Track spaces we've already notified about so we don't re-show
  const notifiedSpaces = React.useRef<Set<string>>(new Set());

  useEffect(() => {
    fetchSpaces();
    fetchRequests();
    fetchFriends();
    const iv = setInterval(fetchSpaces, 5000);
    return () => clearInterval(iv);
  }, []);

  // Show notification when a new space appears in the list (invite received)
  useEffect(() => {
    if (!user || !spaces.length) return;
    spaces.forEach(space => {
      // Only show notification for spaces where I am NOT the host
      // and I haven't been notified yet
      const isHost = getUserId(space.host) === user._id;
      const alreadyNotified = notifiedSpaces.current.has(space._id);
      const amParticipant = space.participants?.some(
        (p: any) => (p.user?._id ?? p.user) === user._id
      );
      if (!isHost && !alreadyNotified && !amParticipant && !inviteNotif) {
        notifiedSpaces.current.add(space._id);
        setInviteNotif({ spaceId: space._id, spaceTitle: space.title, host: space.host });
      }
    });
  }, [spaces, user]);

  // Rejoin space after refresh — restores speaker/cohost role
  useEffect(() => {
    if (activeSpaceId && !activeSpace) {
      setRejoining(true);
      rejoinSpace(activeSpaceId).finally(() => setRejoining(false));
    }
  }, [activeSpaceId]);

  // Listen for real-time events
  useEffect(() => {
    const off1 = on("space_ended", () => fetchSpaces());
    const off2 = on("space_invite", (data: {spaceId: string; spaceTitle: string; host: any}) => {
      setInviteNotif(data);
      fetchSpaces(); // refresh list so the space appears
    });
    const off3 = on("spaces_refresh", () => fetchSpaces());
    return () => { off1(); off2(); off3(); };
  }, []);

  const filtered = spaces.filter((s) =>
    s.title.toLowerCase().includes(query.toLowerCase()) ||
    (s.topic || "").toLowerCase().includes(query.toLowerCase()) ||
    getDisplayName(s.host).toLowerCase().includes(query.toLowerCase())
  );

  const handleJoin = async (space: Space) => {
    if (getUserId(space.host) === user?._id) {
      // My own space
      setActiveSpace(space);
      return;
    }
    setJoiningId(space._id);
    const result = await joinSpace(space._id);
    setJoiningId(null);
    if (result === "invite_only") setRequestSpace(space);
  };

  const handleCreate = async (data: { title: string; topic: string; inviteOnly: boolean; recordingEnabled: boolean }) => {
    const space = await createSpace(data);
    setCreateOpen(false);
    setActiveSpace(space);
  };

  if (activeSpace) {
    return <SpaceRoom onLeave={() => {}} onEnd={() => {}} />;
  }

  if (rejoining) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-violet-500 border-t-transparent animate-spin" />
          <p className="text-zinc-500 text-sm">Rejoining space...</p>
        </div>
      </div>
    );
  }

  return (
    <AuthGuard>
      {/* Invite notification */}
      <AnimatePresence>
        {inviteNotif && (
          <motion.div
            initial={{ opacity: 0, y: -60 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -60 }}
            className="fixed top-4 left-0 right-0 z-[999] flex justify-center px-4"
          >
            <div className="bg-zinc-900 border border-violet-500/30 rounded-2xl px-4 py-3 shadow-2xl flex items-center gap-3 max-w-sm w-full">
              <div className="w-9 h-9 rounded-xl bg-violet-600 flex items-center justify-center shrink-0">
                <Bell className="w-4 h-4 text-white" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-white text-sm font-medium truncate">You&apos;re invited!</p>
                <p className="text-zinc-400 text-xs truncate">{inviteNotif.spaceTitle}</p>
              </div>
              <div className="flex gap-2 shrink-0">
                <button onClick={() => setInviteNotif(null)}
                  className="text-xs text-zinc-500 hover:text-zinc-300 transition-colors px-2">
                  Dismiss
                </button>
                <button onClick={async () => {
                  const n = inviteNotif;
                  setInviteNotif(null);
                  setJoiningId(n.spaceId);
                  const result = await joinSpace(n.spaceId);
                  setJoiningId(null);
                  if (result === "invite_only") setRequestSpace(spaces.find(s => s._id === n.spaceId) || null);
                }}
                  className="text-xs text-white bg-violet-600 hover:bg-violet-500 rounded-xl px-3 py-1.5 transition-colors font-medium">
                  Join
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="min-h-screen bg-zinc-950 text-white">
        {/* Nav */}
        <header className="sticky top-0 z-40 bg-zinc-950/95 backdrop-blur-xl border-b border-zinc-800/60">
          <div className="max-w-2xl mx-auto px-5 py-4 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-violet-600 flex items-center justify-center">
                <Waves className="w-4 h-4 text-white" />
              </div>
              <span className="font-bold text-white text-lg">Spaces</span>
            </div>
            <div className="flex items-center gap-2">
              <Link href="/friends" className="relative w-9 h-9 rounded-xl bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 flex items-center justify-center transition-colors">
                <Users className="w-4 h-4 text-zinc-400" />
                {requests.length > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white text-[9px] rounded-full flex items-center justify-center font-bold">
                    {requests.length}
                  </span>
                )}
              </Link>
              <button onClick={logout} className="w-9 h-9 rounded-xl bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 flex items-center justify-center transition-colors">
                <LogOut className="w-4 h-4 text-zinc-400" />
              </button>
              {user && (
                <Avatar initials={getInitials(user.displayName)} color={stringToColor(user._id || user.username)} size="sm" ring />
              )}
            </div>
          </div>
        </header>

        <main className="max-w-2xl mx-auto px-5 pb-28">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
            className="py-8 flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold">Live spaces</h1>
              <p className="text-zinc-500 text-sm mt-0.5">{spaces.length} happening now</p>
            </div>
            <button onClick={() => setCreateOpen(true)}
              className="hidden sm:flex items-center gap-2 bg-violet-600 hover:bg-violet-500 text-white rounded-2xl px-4 py-2.5 text-sm font-semibold transition-all active:scale-95 shadow-lg shadow-violet-900/30">
              <Plus className="w-4 h-4" /> Start space
            </button>
          </motion.div>

          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.15 }} className="relative mb-6">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-600" />
            <input value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder="Search spaces..."
              className="w-full bg-zinc-900 border border-zinc-800 focus:border-zinc-600 rounded-2xl pl-11 pr-4 py-3 text-sm text-white placeholder:text-zinc-600 outline-none transition-colors" />
          </motion.div>

          <div className="space-y-3">
            {filtered.length === 0 ? (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center py-16">
                <Waves className="w-10 h-10 text-zinc-800 mx-auto mb-3" />
                <p className="text-zinc-500 font-medium">No live spaces</p>
                <p className="text-zinc-700 text-sm mt-1">Be the first to start one</p>
              </motion.div>
            ) : (
              filtered.map((space, i) => (
                <div key={space._id} className="relative">
                  <SpaceCard space={space} onJoin={handleJoin} index={i} />
                  {joiningId === space._id && (
                    <div className="absolute inset-0 bg-zinc-950/60 rounded-2xl flex items-center justify-center">
                      <Loader2 className="w-6 h-6 text-violet-400 animate-spin" />
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </main>

        {/* FAB */}
        <motion.button
          initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.4, type: "spring" }}
          onClick={() => setCreateOpen(true)}
          className="fixed bottom-6 right-6 w-14 h-14 rounded-2xl bg-violet-600 hover:bg-violet-500 shadow-lg shadow-violet-900/40 flex items-center justify-center transition-all active:scale-90 sm:hidden">
          <Plus className="w-6 h-6 text-white" />
        </motion.button>

        <CreateSpaceModal open={createOpen} onClose={() => setCreateOpen(false)} onCreate={handleCreate} />
        {requestSpace && (
          <RequestToJoinModal open={true} onClose={() => setRequestSpace(null)} space={requestSpace} />
        )}
      </div>
    </AuthGuard>
  );
}