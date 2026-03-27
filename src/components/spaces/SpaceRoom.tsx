"use client";
import React, { useEffect, useState, useCallback, useRef, useMemo } from "react";
import { motion, AnimatePresence } from "motion/react";
import { LiveKitRoom, RoomAudioRenderer, useParticipants, useLocalParticipant, useConnectionState } from "@livekit/components-react";
import { ConnectionState } from "livekit-client";
import { Mic, MicOff, PhoneOff, UserPlus, Users, Bell, Lock, Radio, Crown, Shield, Hand } from "lucide-react";
import { useSpacesStore } from "@/hooks/useSpacesStore";
import { useAuthStore } from "@/hooks/useAuthStore";
import { useSocket } from "@/hooks/useSocket";
import { Space } from "@/types";
import { cn, getInitials, stringToColor, getUserId, getDisplayName, getUsername } from "@/lib/utils";
import { spacesApi, SPEAKER_LIMIT, COHOST_LIMIT } from "@/lib/api";
import { InviteModal } from "./InviteModal";
import { Avatar } from "./Avatar";

const ROLE_CONFIG = {
  host:     { label: "Host",     bg: "bg-amber-500",   Icon: Crown  },
  cohost:   { label: "Co-host",  bg: "bg-violet-600",  Icon: Shield },
  speaker:  { label: "Speaker",  bg: "bg-emerald-600", Icon: Mic    },
  listener: { label: "Listener", bg: "bg-zinc-700",    Icon: Users  },
};

// Module-level ref — bridges LiveKitRoom internals to outer UI
const localRef = { current: null as any };

// Inside LiveKitRoom — audio only
function LiveKitBridge({ onSpeaking, onReady }: {
  onSpeaking: (m: Record<string, boolean>) => void;
  onReady: (lp: any) => void;
}) {
  const { localParticipant } = useLocalParticipant();
  const participants = useParticipants();
  const connectionState = useConnectionState();

  useEffect(() => {
    localRef.current = localParticipant;
  }, [localParticipant]);

  // Fire onReady only when fully connected — not just when sid is assigned
  useEffect(() => {
    if (connectionState === ConnectionState.Connected && localParticipant?.sid) {
      onReady(localParticipant);
    }
  }, [connectionState, localParticipant?.sid]);

  useEffect(() => {
    const m: Record<string, boolean> = {};
    participants.forEach(p => { m[p.identity] = p.isSpeaking; });
    onSpeaking(m);
  }, [participants]);

  return <RoomAudioRenderer />;
}

// ─── Room UI ──────────────────────────────────────────────────────────────────
// ALL hooks called unconditionally at top — no hooks after early returns
function RoomUI({ space, onLeave, onEnd, onNeedNewToken, speaking, micOn, setMicOn }: {
  space: Space;
  onLeave: () => void;
  onEnd: () => void;
  onNeedNewToken: () => void;
  speaking: Record<string, boolean>;
  micOn: boolean;
  setMicOn: (v: boolean) => void;
}) {
  const { user } = useAuthStore();
  const { joinSpace, leaveSpace, emitMicChanged, emitSpaceUpdated, emitSpaceEnded, on } = useSocket();

  const [inviteOpen, setInviteOpen]   = useState(false);
  const [inviteTab, setInviteTab]     = useState<"invite"|"requests">("invite");
  const [toast, setToast]             = useState("");
  const [menu, setMenu] = useState<{uid: string; rect: DOMRect} | null>(null);
  const menuJustOpened = useRef(false);

  // Stable refs — never stale
  const prevRoleRef = useRef("");
  const spaceRef    = useRef(space);
  spaceRef.current  = space;  // always latest

  // ── Derived values (all hooks above this line) ────────────────────────────
  const myId    = user?._id ?? "";
  const isHost  = !!(myId && getUserId(space.host) === myId);
  const myP     = space.participants.find(p => getUserId(p.user) === myId);
  const myRole  = isHost ? "host" : (myP?.role ?? "listener");
  const canSpeak  = ["host","cohost","speaker"].includes(myRole);
  const canManage = isHost || myRole === "cohost";

  const participantsWithHost = useMemo(() => {
    const list = [...space.participants];
    const hostId = getUserId(space.host);
    if (!list.some(p => getUserId(p.user) === hostId) && space.host)
      list.unshift({ user: space.host as any, role: "host", micOn: true, handRaised: false, joinedAt: new Date().toISOString() } as any);
    return list.sort((a, b) => ({ host:0,cohost:1,speaker:2,listener:3 }[a.role]??3) - ({ host:0,cohost:1,speaker:2,listener:3 }[b.role]??3));
  }, [space.participants, space.host]);

  const speakReqs   = participantsWithHost.filter(p => p.role === "listener" && p.handRaised);
  const speakerCount = space.participants.filter(p => p.role === "speaker").length;
  const coHostCount  = space.participants.filter(p => p.role === "cohost").length;
  const pendingJoin  = space.joinRequests.filter(r => r.status === "pending").length;

  const showToast = (m: string) => { setToast(m); setTimeout(() => setToast(""), 3000); };

  // Track if page is refreshing so we skip leave_space on refresh
  const isRefreshing = useRef(false);
  useEffect(() => {
    const onBeforeUnload = () => { isRefreshing.current = true; };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  // Socket — subscribe once, use spaceRef.current inside handler so no stale closure
  useEffect(() => {
    joinSpace(space._id);
    const off1 = on("space_state", (updated: Space) => {
      useSpacesStore.getState().updateActiveSpace(updated);
    });
    const off2 = on("space_ended", () => {
      leaveSpace(spaceRef.current._id);
      onLeave();
    });
    return () => {
      off1();
      off2();
      // Only emit leave_space on real unmount, not on page refresh
      if (!isRefreshing.current) {
        leaveSpace(spaceRef.current._id);
      }
    };
  }, []); // empty deps — runs once on mount only

  // Role promotion/demotion → need new Livekit token
  useEffect(() => {
    if (!prevRoleRef.current) { prevRoleRef.current = myRole; return; }
    if (prevRoleRef.current === myRole) return;
    const prev = prevRoleRef.current;
    prevRoleRef.current = myRole;
    const promoted = prev === "listener" && ["speaker","cohost"].includes(myRole);
    const demoted  = ["speaker","cohost"].includes(prev) && myRole === "listener";
    if (promoted) {
      onNeedNewToken();
    } else if (demoted) {
      localRef.current?.setMicrophoneEnabled(false).catch(() => {});
      setMicOn(false);
      onNeedNewToken();
    }
  }, [myRole]);

  // Remote mic mute by host
  const prevDbMic = useRef<boolean|undefined>(undefined);
  useEffect(() => {
    if (!canSpeak) return;
    const db = myP?.micOn ?? true;
    if (prevDbMic.current !== undefined && prevDbMic.current !== db) {
      localRef.current?.setMicrophoneEnabled(db).catch(() => {});
      setMicOn(db);
    }
    prevDbMic.current = db;
  }, [myP?.micOn, canSpeak]);

  // Close menu on outside click
  useEffect(() => {
    const h = () => {
      if (menuJustOpened.current) { menuJustOpened.current = false; return; }
      setMenu(null);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  // ── Actions ───────────────────────────────────────────────────────────────
  const toggleMic = async () => {
    const next = !micOn;
    setMicOn(next);
    await localRef.current?.setMicrophoneEnabled(next);
    const { setMic } = useSpacesStore.getState();
    await setMic(space._id, myId, next);
    emitMicChanged(space._id, myId, next);
  };

  const handleSpeakReq = async () => {
    try {
      if (myP?.handRaised) await spacesApi.cancelSpeakRequest(space._id);
      else await spacesApi.requestToSpeak(space._id);
      emitSpaceUpdated(space._id);
    } catch (e: any) { showToast(e?.response?.data?.error ?? "Failed"); }
  };

  const approveSpeak = async (uid: string) => {
    if (speakerCount >= SPEAKER_LIMIT) { showToast(`Max ${SPEAKER_LIMIT} speakers`); return; }
    try {
      await useSpacesStore.getState().setRole(space._id, uid, "speaker");
      await spacesApi.lowerHand(space._id, uid);
    } catch (e: any) { showToast(e?.response?.data?.error ?? "Failed"); }
  };

  const dismissSpeak = async (uid: string) => {
    try { await spacesApi.lowerHand(space._id, uid); } catch {}
  };

  const assignRole = async (uid: string, role: string) => {
    if (role === "speaker" && speakerCount >= SPEAKER_LIMIT) { showToast(`Max ${SPEAKER_LIMIT} speakers`); return; }
    if (role === "cohost"  && coHostCount  >= COHOST_LIMIT)  { showToast(`Max ${COHOST_LIMIT} co-hosts`);  return; }
    if (myRole === "cohost" && role === "cohost") { showToast("Only host can assign co-hosts"); return; }
    try {
      await useSpacesStore.getState().setRole(space._id, uid, role);
      setMenu(null);
    } catch (e: any) { showToast(e?.response?.data?.error ?? "Failed"); }
  };

  const mutePerson = async (uid: string, on: boolean) => {
    const { setMic } = useSpacesStore.getState();
    await setMic(space._id, uid, on);
    emitMicChanged(space._id, uid, on);
    setMenu(null);
  };

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-zinc-950 flex flex-col">
      {/* Header */}
      <div className="px-5 pt-6 pb-3 max-w-2xl w-full mx-auto">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex flex-wrap gap-2">
            <span className="flex items-center gap-1.5 text-xs font-medium bg-red-500/10 text-red-400 border border-red-500/20 rounded-full px-2.5 py-1">
              <span className="relative flex h-1.5 w-1.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"/>
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-red-500"/>
              </span>
              Live
            </span>
            {space.inviteOnly && <span className="flex items-center gap-1 text-xs bg-violet-500/10 text-violet-400 border border-violet-500/20 rounded-full px-2.5 py-1"><Lock className="w-3 h-3"/> Invite only</span>}
            {space.recordingEnabled && <span className="flex items-center gap-1 text-xs bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded-full px-2.5 py-1"><Radio className="w-3 h-3"/> Recording</span>}
          </div>
          {isHost && pendingJoin > 0 && (
            <button onClick={() => { setInviteTab("requests"); setInviteOpen(true); }}
              className="flex items-center gap-1.5 text-xs bg-amber-500/10 border border-amber-500/30 text-amber-400 rounded-full px-3 py-1.5 hover:bg-amber-500/20 transition-colors">
              <Bell className="w-3.5 h-3.5"/>{pendingJoin} join req
            </button>
          )}
        </div>
        <h1 className="text-white font-bold text-xl">{space.title}</h1>
        {space.topic && <p className="text-zinc-500 text-sm">{space.topic}</p>}
      </div>

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div initial={{ opacity:0,y:-6 }} animate={{ opacity:1,y:0 }} exit={{ opacity:0 }}
            className="px-5 mb-2 max-w-2xl w-full mx-auto">
            <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-sm rounded-xl px-4 py-2.5 text-center">{toast}</div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Speak requests */}
      {canManage && speakReqs.length > 0 && (
        <div className="px-5 mb-3 max-w-2xl w-full mx-auto">
          <div className="bg-amber-500/10 border border-amber-500/25 rounded-2xl">
            <div className="px-4 py-2 border-b border-amber-500/15 flex items-center gap-2">
              <Hand className="w-3.5 h-3.5 text-amber-400"/>
              <span className="text-xs font-semibold text-amber-400 uppercase tracking-wider">Wants to speak ({speakReqs.length})</span>
            </div>
            {speakReqs.map(p => {
              const uid = getUserId(p.user);
              return (
                <div key={uid} className="flex items-center justify-between px-4 py-2.5 border-b border-amber-500/10 last:border-0">
                  <div className="flex items-center gap-2.5">
                    <Avatar initials={getInitials(getDisplayName(p.user))} color={stringToColor(uid)} size="xs"/>
                    <span className="text-sm text-white font-medium">{getDisplayName(p.user)}</span>
                    <span className="text-xs text-zinc-500">@{getUsername(p.user)}</span>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => dismissSpeak(uid)} className="text-xs text-zinc-400 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded-lg px-2.5 py-1 transition-colors">Dismiss</button>
                    <button onClick={() => approveSpeak(uid)} className="text-xs text-white bg-violet-600 hover:bg-violet-500 rounded-lg px-2.5 py-1 transition-colors font-medium">Let speak</button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Participants */}
      <div className="flex-1 overflow-y-auto px-5 max-w-2xl w-full mx-auto" style={{ paddingBottom: 100 }}>
        <div className="bg-zinc-900 rounded-2xl" style={{ overflow: "visible" }}>
          <div className="flex items-center justify-between px-5 py-3 border-b border-zinc-800">
            <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Participants ({space.participants.length})</p>
            <div className="flex gap-3 text-xs text-zinc-600">
              <span>Speakers {speakerCount}/{SPEAKER_LIMIT}</span>
              <span>Co-hosts {coHostCount}/{COHOST_LIMIT}</span>
            </div>
          </div>
          <div className="divide-y divide-zinc-800/60">
            {participantsWithHost.map(p => {
              const uid     = getUserId(p.user);
              const isMe    = uid === myId;
              const color   = stringToColor(uid);
              const role    = p.role as keyof typeof ROLE_CONFIG;
              const rc      = ROLE_CONFIG[role] ?? ROLE_CONFIG.listener;
              const stage   = ["host","cohost","speaker"].includes(role);
              const pMic    = isMe ? micOn : p.micOn;
              const talking = !!speaking[uid];
              const open    = menu?.uid === uid;

              return (
                <div key={uid} className="relative flex items-center justify-between px-5 py-3 hover:bg-zinc-800/30 transition-colors" style={{ overflow:"visible" }}>
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative shrink-0">
                      <div style={talking ? { outline:`2px solid ${color}99`, outlineOffset:"2px", borderRadius:"50%" } : {}}>
                        <Avatar initials={getInitials(getDisplayName(p.user))} color={color} size="md"/>
                      </div>
                      <div className={cn("absolute -bottom-1 -right-1 w-4 h-4 rounded-full flex items-center justify-center", rc.bg)}>
                        <rc.Icon className="w-2 h-2 text-white"/>
                      </div>
                      {p.handRaised && role === "listener" && (
                        <div className="absolute -top-1 -right-1 w-4 h-4 bg-amber-500 rounded-full flex items-center justify-center text-[8px]">✋</div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-medium text-white truncate">{isMe ? `${getDisplayName(p.user)} (You)` : getDisplayName(p.user)}</p>
                        {p.handRaised && role === "listener" && <span className="text-[10px] text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-full px-1.5 py-0.5 shrink-0">wants to speak</span>}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className={cn("text-[10px] font-medium", role==="host"?"text-amber-400":role==="cohost"?"text-violet-400":role==="speaker"?"text-emerald-400":"text-zinc-500")}>{rc.label}</span>
                        <span className="text-zinc-600 text-[10px]">@{getUsername(p.user)}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 ml-3">
                    {stage && (
                      <div className={cn("w-7 h-7 rounded-full flex items-center justify-center", pMic?"bg-emerald-500/15 text-emerald-400":"bg-zinc-800 text-zinc-600")}>
                        {pMic ? <Mic className="w-3.5 h-3.5"/> : <MicOff className="w-3.5 h-3.5"/>}
                      </div>
                    )}
                    {isMe && role === "listener" && (
                      <button onClick={handleSpeakReq} className={cn("flex items-center gap-1.5 text-xs rounded-xl px-3 py-1.5 border font-medium transition-colors", myP?.handRaised?"bg-amber-500/15 border-amber-500/30 text-amber-400":"bg-zinc-800 border-zinc-700 text-zinc-400 hover:bg-zinc-700")}>
                        {myP?.handRaised ? "✋ Cancel" : "✋ Request"}
                      </button>
                    )}
                    {canManage && !isMe && role !== "host" && (
                      <button onMouseDown={e => { menuJustOpened.current = true; const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); setMenu(open ? null : { uid, rect: r }); }} className="w-7 h-7 rounded-full bg-zinc-800 hover:bg-zinc-700 flex items-center justify-center text-zinc-400 text-xs font-bold">···</button>
                    )}
                  </div>
                  {open && menu && (
                    <div onMouseDown={e => { menuJustOpened.current = true; }} style={{ position: "fixed", top: menu.rect.bottom + 4, right: window.innerWidth - menu.rect.right, zIndex: 9999 }} className="bg-zinc-800 border border-zinc-700 rounded-xl shadow-2xl w-48 overflow-hidden">
                      {stage && p.micOn && <button onClick={() => mutePerson(uid, false)} className="w-full flex items-center gap-2.5 px-3 py-2.5 text-sm text-zinc-300 hover:bg-zinc-700 text-left"><MicOff className="w-4 h-4 text-zinc-400"/> Mute</button>}
                      {role==="listener" && speakerCount<SPEAKER_LIMIT && <button onClick={() => assignRole(uid,"speaker")} className="w-full flex items-center gap-2.5 px-3 py-2.5 text-sm text-emerald-400 hover:bg-zinc-700 text-left"><Mic className="w-4 h-4"/> Make speaker</button>}
                      {isHost && role!=="cohost" && coHostCount<COHOST_LIMIT && <button onClick={() => assignRole(uid,"cohost")} className="w-full flex items-center gap-2.5 px-3 py-2.5 text-sm text-violet-400 hover:bg-zinc-700 text-left"><Shield className="w-4 h-4"/> Make co-host</button>}
                      {isHost && role==="cohost" && <button onClick={() => assignRole(uid,"speaker")} className="w-full flex items-center gap-2.5 px-3 py-2.5 text-sm text-zinc-300 hover:bg-zinc-700 text-left"><Mic className="w-4 h-4"/> Demote to speaker</button>}
                      {(role==="cohost"||role==="speaker") && <button onClick={() => assignRole(uid,"listener")} className="w-full flex items-center gap-2.5 px-3 py-2.5 text-sm text-red-400 hover:bg-zinc-700 text-left border-t border-zinc-700"><MicOff className="w-4 h-4"/> Remove from stage</button>}
                      {role==="listener" && p.handRaised && <button onClick={() => approveSpeak(uid)} className="w-full flex items-center gap-2.5 px-3 py-2.5 text-sm text-amber-400 hover:bg-zinc-700 text-left border-t border-zinc-700">✋ Let speak now</button>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom bar */}
      <div className="fixed bottom-0 left-0 right-0 bg-zinc-950/95 backdrop-blur-xl border-t border-zinc-800/60 px-5 py-4">
        <div className="flex items-center justify-between max-w-2xl mx-auto">
          <div>
            {canSpeak ? (
              <button onClick={toggleMic} className={cn("w-12 h-12 rounded-2xl flex items-center justify-center transition-all", micOn?"bg-emerald-500/15 border border-emerald-500/30 text-emerald-400":"bg-zinc-800 border border-zinc-700 text-zinc-500")}>
                {micOn ? <Mic className="w-5 h-5"/> : <MicOff className="w-5 h-5"/>}
              </button>
            ) : (
              <button onClick={handleSpeakReq} className={cn("flex items-center gap-2 rounded-2xl px-4 py-3 text-sm font-medium border transition-colors", myP?.handRaised?"bg-amber-500/15 border-amber-500/30 text-amber-400":"bg-zinc-800 border-zinc-700 text-zinc-400 hover:bg-zinc-700")}>
                <Hand className="w-4 h-4"/>{myP?.handRaised?"Cancel request":"Request to speak"}
              </button>
            )}
          </div>
          <button onClick={isHost ? async () => { emitSpaceEnded(space._id); onEnd(); } : onLeave}
            className="flex items-center gap-2 bg-red-500/15 border border-red-500/30 text-red-400 hover:bg-red-500/25 rounded-2xl px-5 py-3 text-sm font-semibold transition-colors">
            <PhoneOff className="w-4 h-4"/>{isHost?"End space":"Leave"}
          </button>
          <div className="flex items-center gap-3">
            {canManage && (
              <button onClick={() => { setInviteTab("invite"); setInviteOpen(true); }}
                className="relative w-12 h-12 rounded-2xl bg-violet-500/15 border border-violet-500/30 text-violet-400 hover:bg-violet-500/25 flex items-center justify-center transition-colors">
                <UserPlus className="w-5 h-5"/>
                {(pendingJoin + speakReqs.length) > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white text-[9px] rounded-full flex items-center justify-center font-bold">{pendingJoin + speakReqs.length}</span>
                )}
              </button>
            )}
            <button className="w-12 h-12 rounded-2xl bg-zinc-800 border border-zinc-700 text-zinc-400 hover:bg-zinc-700 flex items-center justify-center"><Users className="w-5 h-5"/></button>
          </div>
        </div>
      </div>

      <InviteModal open={inviteOpen} onClose={() => setInviteOpen(false)} space={space} tab={inviteTab}
        onInvite={async uid => { await useSpacesStore.getState().inviteUser(space._id, uid); emitSpaceUpdated(space._id); }}
        onApprove={async rid => { await useSpacesStore.getState().approveRequest(space._id, rid); emitSpaceUpdated(space._id); }}
        onDeny={async rid => { await useSpacesStore.getState().denyRequest(space._id, rid); emitSpaceUpdated(space._id); }}
        friends={[]}/>
    </div>
  );
}

// ─── Outer wrapper ────────────────────────────────────────────────────────────
export function SpaceRoom({ onLeave, onEnd }: { onLeave: () => void; onEnd: () => void }) {
  const { activeSpace: space, livekitToken, livekitUrl, fetchToken, leaveSpace, leaveSpaceHard, endSpace } = useSpacesStore();
  const { user } = useAuthStore();
  const [roomKey, setRoomKey]   = useState(0);
  const [speaking, setSpeaking] = useState<Record<string,boolean>>({});
  const [micOn, setMicOn]       = useState(false);
  const refreshing = useRef(false);
  const spaceIdRef = useRef("");

  useEffect(() => {
    if (space) spaceIdRef.current = space._id;
    if (space && !livekitToken) fetchToken(space._id).catch(console.error);
  }, [space?._id]);

  // When LiveKit is ready, enable mic if speaker/host
  // Retry with backoff until the track is actually published
  const handleReady = useCallback((lp: any) => {
    const s = useSpacesStore.getState().activeSpace;
    if (!s || !user) return;
    const myId   = user._id ?? "";
    const isHost = getUserId(s.host) === myId;
    const myP    = s.participants.find(p => getUserId(p.user) === myId);
    const role   = isHost ? "host" : (myP?.role ?? "listener");
    if (!["host","cohost","speaker"].includes(role)) return;

    const dbMicOn = myP?.micOn ?? true;
    setMicOn(dbMicOn);

    // Retry enabling mic — LiveKit needs time to establish publish capability
    let attempts = 0;
    const tryEnable = async () => {
      attempts++;
      try {
        await lp.setMicrophoneEnabled(dbMicOn);
        // Verify it actually worked
        const track = lp.getTrackPublication("microphone");
        if (dbMicOn && !track?.isSubscribed && attempts < 8) {
          setTimeout(tryEnable, 500 * attempts);
        }
      } catch {
        if (attempts < 8) setTimeout(tryEnable, 500 * attempts);
      }
    };
    setTimeout(tryEnable, 500); // initial delay for LiveKit to be fully ready
  }, [user?._id]);

  const handleNeedNewToken = useCallback(async () => {
    if (refreshing.current) return;
    refreshing.current = true;
    try {
      await fetchToken(spaceIdRef.current);
      setRoomKey(k => k + 1);
    } finally {
      setTimeout(() => { refreshing.current = false; }, 2000);
    }
  }, []);

  if (!space || !user) return null;

  if (!livekitToken || !livekitUrl) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-violet-500 border-t-transparent animate-spin"/>
          <p className="text-zinc-500 text-sm">Connecting...</p>
        </div>
      </div>
    );
  }

  return (
    <>
      {/* Hidden LiveKit connection — pure WebRTC, no UI */}
      <div style={{ position:"fixed", width:0, height:0, overflow:"hidden", pointerEvents:"none", zIndex:-1 }}>
        <LiveKitRoom key={roomKey} token={livekitToken} serverUrl={livekitUrl} connect audio={false} video={false}
          onDisconnected={async () => {
            if (refreshing.current) return;
            await leaveSpace(space._id);
            onLeave();
          }}>
          <LiveKitBridge onSpeaking={setSpeaking} onReady={handleReady}/>
        </LiveKitRoom>
      </div>

      {/* Full UI — zero LiveKit DOM overhead */}
      <RoomUI
        space={space}
        onLeave={async () => { await leaveSpaceHard(space._id); onLeave(); }}
        onEnd={async () => { await endSpace(space._id); onEnd(); }}
        onNeedNewToken={handleNeedNewToken}
        speaking={speaking}
        micOn={micOn}
        setMicOn={setMicOn}
      />
    </>
  );
}