/**
 * InterrogationScene
 *
 * Complete cinematic interrogation panel replacing the old simple chat.
 * Layout:
 *   ┌─────────────────────────────────────────────────────────┐
 *   │  INTERROGATION ROOM backdrop                            │
 *   │  ┌──────────────────────┐  ┌───────────────────────┐   │
 *   │  │  Suspect character   │  │  Suspect profile +    │   │
 *   │  │  (animated SVG)      │  │  dialogue history     │   │
 *   │  └──────────────────────┘  └───────────────────────┘   │
 *   │  ─────────────── input toolbar ─────────────────────   │
 *   └─────────────────────────────────────────────────────────┘
 *
 * Props are purely the same data already available in GameInterface —
 * nothing new added to the game state.
 */

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Send, Loader2, ChevronDown, ChevronUp,
  AlertTriangle, Zap, Eye,
} from 'lucide-react';
import { cn } from '../lib/utils';
import SuspectAvatar, { type AnimationState } from './SuspectAvatar';
import { deriveAnimationState } from './EmotionController';
import type { InterrogationMessage } from '../types';

interface InterrogationSceneProps {
  npc: any;                        // Suspect | Witness
  dialogue: InterrogationMessage[];
  collectedEvidence: any[];
  isInterviewing: boolean;
  question: string;
  approach: 'neutral' | 'aggressive' | 'empathetic';
  selectedEvidence: string | null;
  caseClosed: boolean;
  contradictionAlert: string | null;
  clueFoundAlert: string | null;
  chatEndRef: React.RefObject<HTMLDivElement>;
  onQuestion: (q: string) => void;
  onApproach: (a: 'neutral' | 'aggressive' | 'empathetic') => void;
  onEvidence: (id: string | null) => void;
  onAsk: () => void;
}

function getEmotionalStateColor(state?: string) {
  switch (state) {
    case 'calm':        return 'bg-green-500/20 text-green-400 border-green-500/30';
    case 'nervous':     return 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30';
    case 'angry':       return 'bg-red-500/20 text-red-400 border-red-500/30';
    case 'hostile':     return 'bg-red-600/20 text-red-500 border-red-600/30';
    case 'sad':         return 'bg-blue-500/20 text-blue-400 border-blue-500/30';
    case 'defensive':   return 'bg-orange-500/20 text-orange-400 border-orange-500/30';
    case 'cooperative': return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30';
    default:            return 'bg-gray-500/20 text-gray-400 border-gray-500/30';
  }
}

export default function InterrogationScene({
  npc, dialogue, collectedEvidence, isInterviewing,
  question, approach, selectedEvidence, caseClosed,
  contradictionAlert, clueFoundAlert, chatEndRef,
  onQuestion, onApproach, onEvidence, onAsk,
}: InterrogationSceneProps) {

  const [profileExpanded, setProfileExpanded] = useState(false);
  // Track whether evidence was just presented (last message had evidenceId)
  const lastMsg = dialogue[dialogue.length - 1];
  const evidenceJustPresented = !!(lastMsg?.evidenceId && lastMsg?.type === 'player');

  // Derive animation state
  const [animState, setAnimState] = useState<AnimationState>('idle');
  const [wasResponding, setWasResponding] = useState(false);

  useEffect(() => {
    const next = deriveAnimationState({
      emotionalStateCurrent: npc.emotionalState?.current,
      isResponding: wasResponding,
      contradictionDetected: !!contradictionAlert,
      evidencePresented: evidenceJustPresented,
      isWaiting: isInterviewing,
    });
    setAnimState(next);
  }, [
    npc.emotionalState?.current,
    isInterviewing,
    contradictionAlert,
    evidenceJustPresented,
    wasResponding,
  ]);

  // Track talking: set wasResponding true when last message is NPC
  useEffect(() => {
    if (dialogue.length > 0 && dialogue[dialogue.length - 1].type === 'npc') {
      setWasResponding(true);
      const t = setTimeout(() => setWasResponding(false), 3500);
      return () => clearTimeout(t);
    }
  }, [dialogue.length]);

  const isSuspect = 'alibi' in npc;
  const hasExposedLies = (npc.exposedLies?.length ?? 0) > 0;

  return (
    <motion.div
      key={npc.id}
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.3 }}
      className="rounded-2xl overflow-hidden border border-border/40"
      style={{
        background: 'linear-gradient(160deg, #0a0e1a 0%, #111827 50%, #0d1117 100%)',
      }}
    >
      {/* ── Cinematic interrogation room backdrop ── */}
      <div className="relative">
        {/* Background atmosphere */}
        <div
          className="absolute inset-0 opacity-30 pointer-events-none"
          style={{
            background: `
              radial-gradient(ellipse 60% 40% at 50% 100%, rgba(6,182,212,0.08) 0%, transparent 70%),
              radial-gradient(ellipse 100% 60% at 20% 50%, rgba(30,20,60,0.6) 0%, transparent 60%),
              radial-gradient(ellipse 100% 60% at 80% 50%, rgba(30,20,60,0.6) 0%, transparent 60%)
            `,
          }}
        />
        {/* Ceiling light ray */}
        <div
          className="absolute left-1/2 -translate-x-1/2 top-0 w-40 opacity-20 pointer-events-none"
          style={{
            height: 180,
            background: 'linear-gradient(to bottom, rgba(255,240,180,0.6) 0%, transparent 100%)',
            clipPath: 'polygon(30% 0%, 70% 0%, 100% 100%, 0% 100%)',
          }}
        />

        {/* Two-column layout: Character | Profile + Chat */}
        <div className="relative flex flex-col lg:flex-row gap-0">

          {/* ── Left: Animated character ── */}
          <div className="flex flex-col items-center justify-end px-6 pt-8 pb-4 lg:w-64 lg:shrink-0 bg-black/20">
            {/* Floor shadow */}
            <div
              className="absolute bottom-0 left-1/2 -translate-x-1/2 w-40 h-6 opacity-40 pointer-events-none"
              style={{ background: 'radial-gradient(ellipse, rgba(0,0,0,0.6) 0%, transparent 70%)' }}
            />
            {/* Character SVG */}
            <motion.div
              animate={
                animState === 'nervous' || animState === 'scared'
                  ? { x: [0, -2, 2, -1, 1, 0], transition: { duration: 0.5, repeat: Infinity } }
                  : animState === 'angry'
                    ? { x: [0, 1, -1, 1, 0],   transition: { duration: 0.3, repeat: Infinity } }
                    : { x: 0 }
              }
              className="relative z-10"
            >
              <SuspectAvatar
                npc={npc}
                animationState={animState}
                gender={isSuspect && npc.appearance?.toLowerCase().includes('her') ? 'female' : undefined}
                size={200}
              />
            </motion.div>

            {/* Name tag */}
            <div className="relative z-10 mt-2 text-center">
              <p className="text-sm font-bold text-white leading-tight">{npc.name}</p>
              <p className="text-[11px] text-primary/80">{npc.occupation}</p>
              <div className="flex justify-center mt-1">
                <span className={cn('text-[9px] px-2 py-0.5 rounded-full border', getEmotionalStateColor(npc.emotionalState?.current))}>
                  {npc.emotionalState?.current ?? 'calm'}
                </span>
              </div>
            </div>
          </div>

          {/* ── Right: Profile + Chat ── */}
          <div className="flex-1 flex flex-col min-w-0">

            {/* Profile header (collapsible) */}
            <div className="border-b border-border/30 bg-black/10">
              <button
                onClick={() => setProfileExpanded(v => !v)}
                className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-white/5 transition-colors"
              >
                <div className={cn(
                  'w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-sm font-bold',
                  isSuspect ? 'bg-red-500/20 text-red-400' : 'bg-blue-500/20 text-blue-400'
                )}>
                  {npc.name.charAt(0)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-white">{npc.name}</span>
                    <span className={cn(
                      'text-[9px] px-1.5 py-0.5 rounded-full border font-bold uppercase',
                      isSuspect ? 'border-red-500/30 bg-red-500/10 text-red-400' : 'border-blue-500/30 bg-blue-500/10 text-blue-400'
                    )}>
                      {isSuspect ? 'Suspect' : 'Witness'}
                    </span>
                    {hasExposedLies && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-orange-500/20 border border-orange-500/30 text-orange-400 font-bold uppercase">
                        ⚠ Contradicted
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-textMuted truncate">{npc.occupation}{npc.age ? ` · Age ${npc.age}` : ''}</p>
                </div>
                {profileExpanded
                  ? <ChevronUp className="w-4 h-4 text-textMuted shrink-0" />
                  : <ChevronDown className="w-4 h-4 text-textMuted shrink-0" />
                }
              </button>

              {/* Expanded profile details */}
              <AnimatePresence>
                {profileExpanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden"
                  >
                    <div className="px-4 pb-4 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {npc.personality && (
                        <div className="col-span-full p-2 rounded-lg bg-white/5 border border-white/10">
                          <p className="text-textMuted uppercase tracking-wide text-[9px] font-bold mb-0.5">Personality</p>
                          <p className="text-white/80 italic">{npc.personality}</p>
                        </div>
                      )}
                      {isSuspect && npc.alibi && (
                        <div className="p-2 rounded-lg bg-white/5 border border-white/10">
                          <p className="text-textMuted uppercase tracking-wide text-[9px] font-bold mb-0.5">Alibi</p>
                          <p className="text-white/80">{npc.alibi}</p>
                        </div>
                      )}
                      {isSuspect && npc.appearance && (
                        <div className="p-2 rounded-lg bg-white/5 border border-white/10">
                          <p className="text-textMuted uppercase tracking-wide text-[9px] font-bold mb-0.5">Appearance</p>
                          <p className="text-white/80">{npc.appearance}</p>
                        </div>
                      )}
                      {!isSuspect && npc.testimony && (
                        <div className="col-span-full p-2 rounded-lg bg-white/5 border border-white/10">
                          <p className="text-textMuted uppercase tracking-wide text-[9px] font-bold mb-0.5">Testimony</p>
                          <p className="text-white/80 italic">{npc.testimony}</p>
                        </div>
                      )}
                      {isSuspect && npc.exposedLies?.length > 0 && (
                        <div className="col-span-full p-2 rounded-lg bg-red-500/10 border border-red-500/30">
                          <p className="text-red-400 uppercase tracking-wide text-[9px] font-bold mb-1">⚠ Exposed Contradictions</p>
                          {npc.exposedLies.map((lie: string, i: number) => (
                            <p key={i} className="text-red-300 text-[10px]">· {lie}</p>
                          ))}
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* ── In-chat event banners ── */}
            <div className="px-4 pt-2 space-y-1.5">
              <AnimatePresence>
                {contradictionAlert && (
                  <motion.div
                    key="contradiction"
                    initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
                    className="flex items-start gap-2 px-3 py-2 rounded-xl bg-red-500/15 border border-red-500/40 text-xs"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                    <p className="text-red-300 font-medium leading-snug">{contradictionAlert}</p>
                  </motion.div>
                )}
                {clueFoundAlert && (
                  <motion.div
                    key="cluefound"
                    initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
                    className="flex items-start gap-2 px-3 py-2 rounded-xl bg-success/15 border border-success/40 text-xs"
                  >
                    <Zap className="w-3.5 h-3.5 text-success shrink-0 mt-0.5" />
                    <p className="text-green-300 font-medium leading-snug">{clueFoundAlert}</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* ── Chat history ── */}
            <div className="flex-1 px-4 py-3 space-y-3 overflow-y-auto custom-scrollbar" style={{ maxHeight: 320 }}>
              {dialogue.length === 0 ? (
                <div className="text-center py-10">
                  <Eye className="w-8 h-8 text-primary/30 mx-auto mb-2" />
                  <p className="text-textMuted/60 text-sm italic">
                    Begin interrogating {npc.name}.
                  </p>
                  <p className="text-textMuted/40 text-xs mt-1">Choose your approach and ask a question.</p>
                </div>
              ) : (
                dialogue.map((msg, index) => (
                  <motion.div
                    key={index}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.02 }}
                    className={cn('flex gap-2 items-end', msg.type === 'player' ? 'flex-row-reverse' : 'flex-row')}
                  >
                    {/* Avatar */}
                    <div className={cn(
                      'w-6 h-6 rounded-full shrink-0 flex items-center justify-center text-[10px] font-bold mb-0.5',
                      msg.type === 'player'
                        ? 'bg-primary/30 border border-primary/40 text-primary'
                        : 'bg-white/10 border border-white/20 text-white/60'
                    )}>
                      {msg.type === 'player' ? '🕵' : npc.name.charAt(0)}
                    </div>
                    {/* Bubble */}
                    <div className={cn(
                      'max-w-[78%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed',
                      msg.type === 'player'
                        ? 'bg-primary/20 border border-primary/25 rounded-br-sm text-white'
                        : 'bg-white/8 border border-white/12 rounded-bl-sm text-white/90'
                    )}
                      style={msg.type === 'npc' ? { background: 'rgba(255,255,255,0.06)' } : undefined}
                    >
                      <p className="text-[9px] font-semibold mb-0.5 opacity-60">
                        {msg.type === 'player' ? 'Detective' : npc.name}
                      </p>
                      <p>{msg.content}</p>
                      {msg.emotionalReaction && msg.type === 'npc' && (
                        <span className={cn(
                          'inline-block mt-1.5 text-[9px] px-1.5 py-0.5 rounded-full border',
                          getEmotionalStateColor(msg.emotionalReaction)
                        )}>
                          {msg.emotionalReaction}
                        </span>
                      )}
                      {msg.timestamp && (
                        <p className="text-[8px] opacity-30 mt-1 text-right">
                          {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </p>
                      )}
                    </div>
                  </motion.div>
                ))
              )}
              <div ref={chatEndRef} />
            </div>

            {/* ── Input toolbar ── */}
            <div className="border-t border-white/10 p-3 space-y-2 bg-black/20">
              {/* Evidence + approach row */}
              <div className="flex items-center gap-2 flex-wrap">
                {/* Approach buttons */}
                <div className="flex gap-1">
                  {([
                    { key: 'neutral',    label: 'Neutral',    cls: 'border-primary/40 bg-primary/10 text-primary' },
                    { key: 'aggressive', label: 'Aggressive', cls: 'border-red-500/40 bg-red-500/10 text-red-400' },
                    { key: 'empathetic', label: 'Empathetic', cls: 'border-green-500/40 bg-green-500/10 text-green-400' },
                  ] as const).map(a => (
                    <button
                      key={a.key}
                      onClick={() => onApproach(a.key)}
                      className={cn(
                        'px-2 py-1 rounded-lg text-[10px] border font-medium transition-all',
                        approach === a.key ? a.cls : 'border-white/15 text-white/50 hover:border-white/30'
                      )}
                    >
                      {a.label}
                    </button>
                  ))}
                </div>

                {/* Evidence selector */}
                {collectedEvidence.length > 0 && (
                  <select
                    value={selectedEvidence || ''}
                    onChange={e => onEvidence(e.target.value || null)}
                    className="text-[10px] px-2 py-1 rounded-lg border border-white/15 bg-black/40 text-white/70 flex-1"
                    style={{ appearance: 'none', minWidth: 80 }}
                  >
                    <option value="" style={{ background: '#0d1117' }}>No evidence</option>
                    {collectedEvidence.map(ev => (
                      <option key={ev.id} value={ev.id} style={{ background: '#0d1117' }}>{ev.name}</option>
                    ))}
                  </select>
                )}
              </div>

              {/* Question input + send */}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={question}
                  onChange={e => onQuestion(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); onAsk(); } }}
                  placeholder={`Ask ${npc.name} a question…`}
                  disabled={isInterviewing || caseClosed}
                  className="flex-1 px-3 py-2 rounded-xl text-sm bg-white/8 border border-white/15 text-white placeholder:text-white/30 focus:outline-none focus:border-primary/40 focus:ring-1 focus:ring-primary/20 disabled:opacity-40 transition-all"
                  style={{ background: 'rgba(255,255,255,0.06)' }}
                />
                <button
                  onClick={onAsk}
                  disabled={!question.trim() || isInterviewing || caseClosed}
                  className={cn(
                    'flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold transition-all',
                    question.trim() && !isInterviewing && !caseClosed
                      ? 'bg-gradient-to-r from-primary/40 to-accent/40 border border-primary/50 text-white hover:from-primary/50 hover:to-accent/50 shadow-sm shadow-primary/20'
                      : 'opacity-30 cursor-not-allowed border border-white/10 text-white/40'
                  )}
                >
                  {isInterviewing
                    ? <Loader2 className="w-4 h-4 animate-spin" />
                    : <Send className="w-4 h-4" />
                  }
                  <span className="hidden sm:inline">{isInterviewing ? 'Asking…' : 'Ask'}</span>
                </button>
              </div>
            </div>

          </div>
        </div>
      </div>
    </motion.div>
  );
}
