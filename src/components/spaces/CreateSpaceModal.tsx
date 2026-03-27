"use client";
import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { X, Lock, Unlock, Radio, ChevronRight, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface CreateSpaceModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (data: { title: string; topic: string; inviteOnly: boolean; recordingEnabled: boolean }) => Promise<void>;
}

export function CreateSpaceModal({ open, onClose, onCreate }: CreateSpaceModalProps) {
  const [step, setStep] = useState(1);
  const [title, setTitle] = useState("");
  const [topic, setTopic] = useState("");
  const [inviteOnly, setInviteOnly] = useState(true); // default invite only
  // const [recording, setRecording] = useState(false); // TODO: enable when LiveKit egress is configured
  const [loading, setLoading] = useState(false);

  const reset = () => {
    setStep(1);
    setTitle("");
    setTopic("");
    setInviteOnly(true); // reset to default invite only
    // setRecording(false);
  };

  const handleSubmit = async () => {
    setLoading(true);
    try {
      await onCreate({
        title: title.trim(),
        topic: topic.trim(),
        inviteOnly,
        recordingEnabled: false, // always false until egress is configured
        // recordingEnabled: recording,
      });
      reset();
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50" onClick={() => { onClose(); reset(); }} />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ type: "spring", damping: 25, stiffness: 400 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 pointer-events-none"
          >
            <div className="bg-zinc-900 border border-zinc-700/60 rounded-3xl w-full max-w-md pointer-events-auto shadow-2xl overflow-hidden">
              <div className="flex items-center justify-between px-6 pt-6 pb-5 border-b border-zinc-800">
                <div>
                  <h2 className="text-white font-semibold text-lg">Start a Space</h2>
                  <p className="text-zinc-500 text-sm mt-0.5">Step {step} of 2</p>
                </div>
                <button onClick={() => { onClose(); reset(); }} className="w-8 h-8 rounded-full bg-zinc-800 hover:bg-zinc-700 flex items-center justify-center transition-colors">
                  <X className="w-4 h-4 text-zinc-400" />
                </button>
              </div>

              <div className="px-6 py-5">
                <AnimatePresence mode="wait">
                  {step === 1 ? (
                    <motion.div key="s1" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-4">
                      <div>
                        <label className="text-xs font-medium text-zinc-400 uppercase tracking-wider block mb-2">Title *</label>
                        <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)}
                          placeholder="What's this space about?" maxLength={100}
                          className="w-full bg-zinc-800 border border-zinc-700 focus:border-violet-500 rounded-xl px-4 py-3 text-white text-sm placeholder:text-zinc-600 outline-none transition-colors" />
                        <span className="text-[11px] text-zinc-600 mt-1 block text-right">{title.length}/100</span>
                      </div>
                      <div>
                        <label className="text-xs font-medium text-zinc-400 uppercase tracking-wider block mb-2">Description</label>
                        <textarea value={topic} onChange={(e) => setTopic(e.target.value)} rows={3} maxLength={280}
                          placeholder="Give listeners context..."
                          className="w-full bg-zinc-800 border border-zinc-700 focus:border-violet-500 rounded-xl px-4 py-3 text-white text-sm placeholder:text-zinc-600 outline-none transition-colors resize-none" />
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div key="s2" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-3">
                      {/* Invite only — always enabled, toggle disabled for now */}
                      <div className="w-full flex items-center justify-between p-4 rounded-xl border bg-violet-500/10 border-violet-500/30">
                        <div className="flex items-center gap-3">
                          <Lock className="w-4 h-4 text-violet-400" />
                          <div className="text-left">
                            <div className="text-sm font-medium text-violet-300">Invite only</div>
                            <div className="text-xs text-zinc-500 mt-0.5">Only people you invite can join</div>
                          </div>
                        </div>
                        <div className="w-10 h-6 rounded-full relative bg-violet-600 opacity-60">
                          <div className="absolute top-1 left-5 w-4 h-4 bg-white rounded-full" />
                        </div>
                      </div>
                      {/* TODO: enable toggle when open spaces are supported
                      <Toggle
                        active={inviteOnly}
                        onToggle={() => setInviteOnly(!inviteOnly)}
                        icon={inviteOnly ? Lock : Unlock}
                        activeColor="violet"
                        title={inviteOnly ? "Invite only" : "Open to all"}
                        desc={inviteOnly ? "Only people you invite can join" : "Anyone can join or request"}
                      />
                      */}

                      {/* Recording toggle — hidden until LiveKit egress is configured
                      <Toggle
                        active={recording}
                        onToggle={() => setRecording(!recording)}
                        icon={Radio}
                        activeColor="amber"
                        title="Recording"
                        desc="Record this space for later"
                      />
                      */}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div className="px-6 pb-6 flex gap-3">
                {step === 2 && (
                  <button onClick={() => setStep(1)} className="flex-1 py-3 rounded-xl border border-zinc-700 text-zinc-300 text-sm font-medium hover:bg-zinc-800 transition-colors">Back</button>
                )}
                {step === 1 ? (
                  <button onClick={() => title.trim() && setStep(2)} disabled={!title.trim()}
                    className="flex-1 py-3 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2">
                    Next <ChevronRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button onClick={handleSubmit} disabled={loading}
                    className="flex-1 py-3 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2">
                    {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                    {loading ? "Starting..." : "Start Space"}
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

function Toggle({ active, onToggle, icon: Icon, activeColor, title, desc }: any) {
  const colors: any = {
    violet: { bg: "bg-violet-500/10", border: "border-violet-500/30", text: "text-violet-300", icon: "text-violet-400", toggle: "bg-violet-600" },
    amber:  { bg: "bg-amber-500/10",  border: "border-amber-500/30",  text: "text-amber-300",  icon: "text-amber-400",  toggle: "bg-amber-600"  },
  };
  const c = active ? colors[activeColor] : { bg: "bg-zinc-800", border: "border-zinc-700", text: "text-zinc-300", icon: "text-zinc-500", toggle: "bg-zinc-700" };
  return (
    <button onClick={onToggle} className={cn("w-full flex items-center justify-between p-4 rounded-xl border transition-all", c.bg, c.border)}>
      <div className="flex items-center gap-3">
        <Icon className={cn("w-4 h-4", c.icon)} />
        <div className="text-left">
          <div className={cn("text-sm font-medium", c.text)}>{title}</div>
          <div className="text-xs text-zinc-500 mt-0.5">{desc}</div>
        </div>
      </div>
      <div className={cn("w-10 h-6 rounded-full relative transition-colors", c.toggle)}>
        <div className={cn("absolute top-1 w-4 h-4 bg-white rounded-full transition-all", active ? "left-5" : "left-1")} />
      </div>
    </button>
  );
}