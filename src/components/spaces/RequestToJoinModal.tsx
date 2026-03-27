"use client";
import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Lock, Send, Loader2 } from "lucide-react";
import { Space } from "@/types";
import { spacesApi } from "@/lib/api";
import { useAuthStore } from "@/hooks/useAuthStore";
import { useSocket } from "@/hooks/useSocket";
import { Avatar } from "./Avatar";
import { getInitials, stringToColor, getUserId, getDisplayName } from "@/lib/utils";

interface RequestToJoinModalProps {
  open: boolean;
  onClose: () => void;
  space: Space;
}

export function RequestToJoinModal({ open, onClose, space }: RequestToJoinModalProps) {
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const { user } = useAuthStore();
  const { emitSpaceUpdated } = useSocket();

  const handleSend = async () => {
    setLoading(true);
    try {
      await spacesApi.requestJoin(space._id);
      // ✅ Tell the host's browser to refresh space state in real-time
      emitSpaceUpdated(space._id);
      setSent(true);
    } catch {
      // Already requested — still show sent
      setSent(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92 }}
            transition={{ type: "spring", damping: 25, stiffness: 380 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-6 pointer-events-none"
          >
            <div className="bg-zinc-900 border border-zinc-700/60 rounded-3xl w-full max-w-sm pointer-events-auto shadow-2xl overflow-hidden">
              <div className="p-6 text-center">
                <div className="w-14 h-14 rounded-2xl bg-violet-500/10 border border-violet-500/20 flex items-center justify-center mx-auto mb-4">
                  <Lock className="w-6 h-6 text-violet-400" />
                </div>
                <h2 className="text-white font-semibold text-lg mb-1">Invite only</h2>
                <p className="text-zinc-500 text-sm mb-5">
                  <span className="text-zinc-300 font-medium">{space.title}</span> requires an invitation from the host.
                </p>

                <div className="flex items-center gap-3 bg-zinc-800/60 rounded-xl p-3 mb-5 text-left">
                  <Avatar
                    initials={getInitials(getDisplayName(space.host))}
                    color={stringToColor(getUserId(space.host))}
                    size="sm"
                  />
                  <div>
                    <p className="text-xs text-zinc-500">Hosted by</p>
                    <p className="text-sm text-white font-medium">{getDisplayName(space.host)}</p>
                  </div>
                </div>

                <AnimatePresence mode="wait">
                  {sent ? (
                    <motion.div
                      key="sent"
                      initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
                      className="py-2"
                    >
                      <div className="w-10 h-10 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 text-xl mx-auto mb-2">
                        ✓
                      </div>
                      <p className="text-white font-medium text-sm">Request sent!</p>
                      <p className="text-zinc-500 text-xs mt-1">
                        The host will see your request immediately
                      </p>
                      <button
                        onClick={onClose}
                        className="mt-4 w-full py-2.5 rounded-xl border border-zinc-700 text-zinc-400 text-sm hover:bg-zinc-800 transition-colors"
                      >
                        Close
                      </button>
                    </motion.div>
                  ) : (
                    <motion.div key="unsent" className="flex flex-col gap-2">
                      <button
                        onClick={handleSend}
                        disabled={loading}
                        className="w-full py-3 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2"
                      >
                        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                        Request to join
                      </button>
                      <button
                        onClick={onClose}
                        className="w-full py-3 rounded-xl border border-zinc-700 text-zinc-400 text-sm hover:bg-zinc-800 transition-colors"
                      >
                        Cancel
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
