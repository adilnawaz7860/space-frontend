"use client";
import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Search, UserPlus, Check, X, Users, UserCheck, Loader2 } from "lucide-react";
import { useFriendsStore } from "@/hooks/useFriendsStore";
import { Avatar } from "@/components/spaces/Avatar";
import { cn, getInitials, stringToColor } from "@/lib/utils";
import { AuthGuard } from "@/components/auth/AuthGuard";

export default function FriendsPage() {
  const { friends, requests, searchResults, fetchFriends, fetchRequests, search, sendRequest, acceptRequest, declineRequest, removeFriend } = useFriendsStore();
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<"friends" | "requests" | "find">("friends");
  const [sent, setSent] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState<string | null>(null);

  useEffect(() => {
    fetchFriends();
    fetchRequests();
  }, []);

  const handleSearch = (q: string) => {
    setQuery(q);
    if (q.length >= 2) search(q);
  };

  const handleSendRequest = async (userId: string) => {
    setLoading(userId);
    try {
      await sendRequest(userId);
      setSent((s) => new Set(s).add(userId));
    } catch { /* already sent or friends */ }
    setLoading(null);
  };

  const TABS = [
    { id: "friends", label: "Friends", icon: Users, count: friends.length },
    { id: "requests", label: "Requests", icon: UserCheck, count: requests.length },
    { id: "find", label: "Find people", icon: Search, count: 0 },
  ] as const;

  return (
    <AuthGuard>
      <div className="min-h-screen bg-zinc-950 text-white max-w-2xl mx-auto px-5 pt-6 pb-24">
        <h1 className="text-2xl font-bold text-white mb-6">Friends</h1>

        {/* Tabs */}
        <div className="flex gap-1 bg-zinc-900 rounded-2xl p-1 mb-6">
          {TABS.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={cn(
                "flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-sm font-medium transition-all",
                tab === t.id ? "bg-zinc-800 text-white" : "text-zinc-500 hover:text-zinc-300"
              )}>
              <t.icon className="w-4 h-4" />
              {t.label}
              {t.count > 0 && (
                <span className={cn("text-[10px] rounded-full px-1.5 py-0.5", tab === t.id ? "bg-violet-600 text-white" : "bg-zinc-700 text-zinc-400")}>
                  {t.count}
                </span>
              )}
            </button>
          ))}
        </div>

        <AnimatePresence mode="wait">
          {tab === "friends" && (
            <motion.div key="friends" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              {friends.length === 0 ? (
                <div className="text-center py-16">
                  <Users className="w-10 h-10 text-zinc-800 mx-auto mb-3" />
                  <p className="text-zinc-500">No friends yet</p>
                  <p className="text-zinc-700 text-sm mt-1">Find people to connect with</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {friends.map((f) => {
                    const color = stringToColor(f._id);
                    return (
                      <div key={f._id} className="flex items-center justify-between bg-zinc-900 rounded-2xl p-4">
                        <div className="flex items-center gap-3">
                          <Avatar initials={getInitials(f.displayName)} color={color} size="md" />
                          <div>
                            <p className="text-sm font-medium text-white">{f.displayName}</p>
                            <p className="text-xs text-zinc-500">@{f.username}</p>
                          </div>
                        </div>
                        <button onClick={() => removeFriend(f._id)}
                          className="text-xs text-zinc-500 hover:text-red-400 bg-zinc-800 hover:bg-red-500/10 border border-zinc-700 hover:border-red-500/20 rounded-xl px-3 py-1.5 transition-all">
                          Remove
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </motion.div>
          )}

          {tab === "requests" && (
            <motion.div key="requests" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              {requests.length === 0 ? (
                <div className="text-center py-16">
                  <UserCheck className="w-10 h-10 text-zinc-800 mx-auto mb-3" />
                  <p className="text-zinc-500">No pending requests</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {requests.map((req) => {
                    const user = req.from;
                    const color = stringToColor((user as any)._id || user.username);
                    return (
                      <div key={(user as any)._id} className="flex items-center justify-between bg-zinc-900 rounded-2xl p-4">
                        <div className="flex items-center gap-3">
                          <Avatar initials={getInitials(user.displayName)} color={color} size="md" />
                          <div>
                            <p className="text-sm font-medium text-white">{user.displayName}</p>
                            <p className="text-xs text-zinc-500">@{user.username}</p>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <button onClick={() => declineRequest((user as any)._id)}
                            className="w-9 h-9 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 flex items-center justify-center transition-colors">
                            <X className="w-4 h-4 text-zinc-400" />
                          </button>
                          <button onClick={() => acceptRequest((user as any)._id)}
                            className="w-9 h-9 rounded-xl bg-violet-600 hover:bg-violet-500 flex items-center justify-center transition-colors">
                            <Check className="w-4 h-4 text-white" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </motion.div>
          )}

          {tab === "find" && (
            <motion.div key="find" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <div className="relative mb-4">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-600" />
                <input
                  value={query}
                  onChange={(e) => handleSearch(e.target.value)}
                  placeholder="Search by username or name..."
                  autoFocus
                  className="w-full bg-zinc-900 border border-zinc-800 focus:border-violet-500 rounded-2xl pl-11 pr-4 py-3 text-sm text-white placeholder:text-zinc-600 outline-none transition-colors"
                />
              </div>
              {query.length < 2 && (
                <p className="text-center text-zinc-600 text-sm py-8">Type at least 2 characters to search</p>
              )}
              {query.length >= 2 && searchResults.length === 0 && (
                <p className="text-center text-zinc-600 text-sm py-8">No users found for "{query}"</p>
              )}
              <div className="space-y-2">
                {searchResults.map((u) => {
                  const color = stringToColor(u._id);
                  const isFriend = friends.some((f) => f._id === u._id);
                  const wasSent = sent.has(u._id);
                  return (
                    <div key={u._id} className="flex items-center justify-between bg-zinc-900 rounded-2xl p-4">
                      <div className="flex items-center gap-3">
                        <Avatar initials={getInitials(u.displayName)} color={color} size="md" />
                        <div>
                          <p className="text-sm font-medium text-white">{u.displayName}</p>
                          <p className="text-xs text-zinc-500">@{u.username}</p>
                          {u.bio && <p className="text-xs text-zinc-600 mt-0.5 max-w-[200px] truncate">{u.bio}</p>}
                        </div>
                      </div>
                      {isFriend ? (
                        <span className="text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-full px-3 py-1.5">Friends</span>
                      ) : wasSent ? (
                        <span className="text-xs text-zinc-400 bg-zinc-800 rounded-full px-3 py-1.5 flex items-center gap-1">
                          <Check className="w-3 h-3" /> Sent
                        </span>
                      ) : (
                        <button onClick={() => handleSendRequest(u._id)} disabled={loading === u._id}
                          className="flex items-center gap-1.5 text-xs text-violet-400 bg-violet-500/10 border border-violet-500/20 hover:bg-violet-500/20 rounded-full px-3 py-1.5 transition-colors font-medium disabled:opacity-50">
                          {loading === u._id ? <Loader2 className="w-3 h-3 animate-spin" /> : <UserPlus className="w-3 h-3" />}
                          Add
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </AuthGuard>
  );
}
