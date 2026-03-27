"use client";
import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { X, Search, Check, UserPlus, Bell } from "lucide-react";
import { Space, User } from "@/types";
import { useFriendsStore } from "@/hooks/useFriendsStore";
import { Avatar } from "./Avatar";
import { cn, getInitials, stringToColor, getUserId } from "@/lib/utils";

interface InviteModalProps {
  open: boolean;
  onClose: () => void;
  space: Space;
  tab?: "invite" | "requests";
  onInvite: (userId: string) => Promise<void>;
  onApprove: (requestId: string) => Promise<void>;
  onDeny: (requestId: string) => Promise<void>;
  friends: User[];
}

export function InviteModal({ open, onClose, space, tab: initialTab = "invite", onInvite, onApprove, onDeny }: InviteModalProps) {
  const [activeTab, setActiveTab] = useState<"invite" | "requests">(initialTab);
  const [query, setQuery] = useState("");
  const [inviting, setInviting] = useState<string | null>(null);
  const { search, searchResults, friends } = useFriendsStore();

  const pendingRequests = space.joinRequests.filter((r) => r.status === "pending");
  const participantIds = space.participants.map((p) => getUserId(p.user));

  // Always show only friends — filter by query client-side
  // No global user search in invite modal — only invite people you know
  const filtered = friends.filter(
    (u) =>
      u.username.toLowerCase().includes(query.toLowerCase()) ||
      u.displayName.toLowerCase().includes(query.toLowerCase())
  );

  const isInvited = (userId: string) => space.invitedUsers.some((u) => getUserId(u) === userId);
  const isInRoom = (userId: string) => participantIds.includes(userId);

  const handleInvite = async (userId: string) => {
    setInviting(userId);
    await onInvite(userId);
    setInviting(null);
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50" onClick={onClose} />
          <motion.div
            initial={{ opacity: 0, y: "100%" }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 350 }}
            className="fixed bottom-0 left-0 right-0 z-50 flex justify-center"
          >
            <div className="bg-zinc-900 border border-zinc-700/60 rounded-t-3xl w-full max-w-md shadow-2xl overflow-hidden max-h-[85vh] flex flex-col">
              <div className="flex justify-center pt-3 pb-1">
                <div className="w-10 h-1 bg-zinc-700 rounded-full" />
              </div>

              <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800">
                <h2 className="text-white font-semibold text-[15px]">People</h2>
                <button onClick={onClose} className="w-7 h-7 rounded-full bg-zinc-800 hover:bg-zinc-700 flex items-center justify-center transition-colors">
                  <X className="w-3.5 h-3.5 text-zinc-400" />
                </button>
              </div>

              {/* Tabs */}
              <div className="flex px-5 pt-3 gap-1 border-b border-zinc-800">
                {(["invite", "requests"] as const).map((t) => (
                  <button key={t} onClick={() => setActiveTab(t)}
                    className={cn("relative px-4 py-2.5 text-sm font-medium capitalize transition-colors", activeTab === t ? "text-violet-400" : "text-zinc-500 hover:text-zinc-300")}>
                    {t === "requests" ? "Join requests" : "Invite friends"}
                    {t === "requests" && pendingRequests.length > 0 && (
                      <span className="ml-1.5 bg-red-500 text-white text-[10px] rounded-full px-1.5 py-0.5">{pendingRequests.length}</span>
                    )}
                    {activeTab === t && <motion.div layoutId="tab-ul" className="absolute bottom-0 left-0 right-0 h-0.5 bg-violet-500 rounded-full" />}
                  </button>
                ))}
              </div>

              <div className="flex-1 overflow-y-auto">
                {activeTab === "invite" && (
                  <div className="p-5">
                    <div className="relative mb-4">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                      <input
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Filter friends..."
                        className="w-full bg-zinc-800 border border-zinc-700 focus:border-violet-500 rounded-xl pl-9 pr-4 py-2.5 text-sm text-white placeholder:text-zinc-600 outline-none transition-colors"
                      />
                    </div>
                    {filtered.length === 0 && (
                      <p className="text-center text-zinc-600 text-sm py-8">
                        {query ? "No users found" : "Add friends to invite them to spaces"}
                      </p>
                    )}
                    <div className="space-y-1">
                      {filtered.map((user) => {
                        const color = stringToColor(user._id);
                        const invited = isInvited(user._id);
                        const inRoom = isInRoom(user._id);
                        return (
                          <div key={user._id} className="flex items-center justify-between py-2.5 px-3 rounded-xl hover:bg-zinc-800/60 transition-colors">
                            <div className="flex items-center gap-3">
                              <Avatar initials={getInitials(user.displayName)} color={color} size="sm" />
                              <div>
                                <p className="text-sm text-white font-medium">{user.displayName}</p>
                                <p className="text-xs text-zinc-500">@{user.username}</p>
                              </div>
                            </div>
                            {inRoom ? (
                              <span className="text-xs text-zinc-500 bg-zinc-800 rounded-full px-2.5 py-1">In space</span>
                            ) : invited ? (
                              <span className="flex items-center gap-1 text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-full px-2.5 py-1">
                                <Check className="w-3 h-3" /> Invited
                              </span>
                            ) : (
                              <button onClick={() => handleInvite(user._id)} disabled={inviting === user._id}
                                className="flex items-center gap-1.5 text-xs text-violet-400 bg-violet-500/10 border border-violet-500/20 hover:bg-violet-500/20 rounded-full px-3 py-1.5 transition-colors font-medium disabled:opacity-50">
                                <UserPlus className="w-3 h-3" /> Invite
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {activeTab === "requests" && (
                  <div className="p-5">
                    {pendingRequests.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-12">
                        <Bell className="w-8 h-8 text-zinc-700 mb-3" />
                        <p className="text-zinc-500 text-sm">No pending requests</p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {pendingRequests.map((req) => {
                          const color = stringToColor(getUserId(req.user));
                          return (
                            <div key={req._id} className="flex items-center justify-between bg-zinc-800/50 rounded-xl p-3">
                              <div className="flex items-center gap-3">
                                <Avatar initials={getInitials(req.user.displayName)} color={color} size="sm" />
                                <div>
                                  <p className="text-sm text-white font-medium">{req.user.displayName}</p>
                                  <p className="text-xs text-zinc-500">@{req.user.username}</p>
                                </div>
                              </div>
                              <div className="flex gap-2">
                                <button onClick={() => onDeny(req._id)}
                                  className="text-xs text-zinc-400 bg-zinc-700 hover:bg-zinc-600 rounded-lg px-3 py-1.5 transition-colors">
                                  Deny
                                </button>
                                <button onClick={() => onApprove(req._id)}
                                  className="text-xs text-white bg-violet-600 hover:bg-violet-500 rounded-lg px-3 py-1.5 transition-colors font-medium">
                                  Approve
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}