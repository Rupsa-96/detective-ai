/**
 * CaseResultScreen
 *
 * Full-screen cinematic overlay for victory and defeat.
 *
 * Victory  → deep black + metallic gold, particles, trophy reveal
 * Defeat   → deep black + dark red, smoke particles, broken badge
 *
 * Props:
 *   result         – the AccusationResult from the backend
 *   caseTitle      – the case title
 *   caseLocation   – location string
 *   discoveredClues – count of discovered clues
 *   totalClues      – total clues in case
 *   collectedEvidence – count of collected evidence
 *   playerRank      – player reputation rank string
 *   onPlayNext      – navigate to new case
 *   onViewReport    – switch to evidence tab (victory only)
 *   onDashboard     – navigate to dashboard
 *   onTryAgain      – reset accusation (defeat + canRetry only)
 *   onReviewEvidence – switch to evidence tab (defeat)
 *   canRetry        – whether retry is allowed
 *   revealCriminal  – whether to show who the real criminal was (only when canRetry=false)
 *   criminalName    – name of the real culprit (shown only when revealCriminal=true)
 */

import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../lib/utils';
import type { AccusationResult } from '../types';

/* ─── Types ─────────────────────────────────────────────────────── */

interface CaseResultScreenProps {
  result: AccusationResult;
  caseTitle: string;
  caseLocation: string;
  discoveredClues: number;
  totalClues: number;
  collectedEvidence: number;
  playerRank: string;
  onPlayNext: () => void;
  onViewReport: () => void;
  onDashboard: () => void;
  onTryAgain: () => void;
  onReviewEvidence: () => void;
  canRetry: boolean;
  revealCriminal: boolean;
  criminalName?: string;
}

/* ─── Particle helpers ───────────────────────────────────────────── */

interface Particle {
  id: number;
  x: number;    // vw %
  delay: number;
  duration: number;
  size: number;
  opacity: number;
  rotate: number;
  color: string;
}

function makeParticles(count: number, colors: string[]): Particle[] {
  return Array.from({ length: count }, (_, i) => ({
    id: i,
    x: Math.random() * 100,
    delay: Math.random() * 3,
    duration: 3 + Math.random() * 4,
    size: 4 + Math.random() * 10,
    opacity: 0.4 + Math.random() * 0.6,
    rotate: Math.random() * 360,
    color: colors[Math.floor(Math.random() * colors.length)],
  }));
}

const GOLD_COLORS   = ['#FFD700', '#FFC107', '#FFECB3', '#FFB300', '#FFF8DC', '#F5DEB3'];
const RED_COLORS    = ['#B71C1C', '#D32F2F', '#FF1744', '#FF5252', '#7F0000', '#CF6679'];
const SMOKE_COLORS  = ['#1a1a1a', '#2d2d2d', '#111111', '#3a3a3a'];

/* ─── SVG Trophy (victory) ───────────────────────────────────────── */
function TrophySVG() {
  return (
    <svg viewBox="0 0 120 140" width={120} height={140} fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="gold-g" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%"   stopColor="#FFD700" />
          <stop offset="40%"  stopColor="#FFF8DC" />
          <stop offset="100%" stopColor="#B8860B" />
        </linearGradient>
        <linearGradient id="gold-dark" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%"   stopColor="#FFD700" />
          <stop offset="100%" stopColor="#8B6914" />
        </linearGradient>
        <filter id="glow-g">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      {/* Base */}
      <rect x={30} y={118} width={60} height={10} rx={4} fill="url(#gold-dark)" />
      <rect x={42} y={108} width={36} height={12} rx={2} fill="url(#gold-g)" />
      {/* Stem */}
      <rect x={52} y={80} width={16} height={30} rx={4} fill="url(#gold-g)" />
      {/* Cup body */}
      <path d="M 25 20 Q 20 55 42 70 L 78 70 Q 100 55 95 20 Z" fill="url(#gold-g)" filter="url(#glow-g)" />
      {/* Handles */}
      <path d="M 25 25 Q 8 40 15 55 Q 20 62 32 60 Q 25 48 28 32 Z" fill="url(#gold-dark)" />
      <path d="M 95 25 Q 112 40 105 55 Q 100 62 88 60 Q 95 48 92 32 Z" fill="url(#gold-dark)" />
      {/* Star in cup */}
      <text x={60} y={52} textAnchor="middle" fontSize={22} fill="#FFF8DC" opacity={0.9}>★</text>
    </svg>
  );
}

/* ─── SVG Broken Badge (defeat) ─────────────────────────────────── */
function BrokenBadgeSVG() {
  return (
    <svg viewBox="0 0 120 140" width={120} height={140} fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="red-g" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%"   stopColor="#B71C1C" />
          <stop offset="50%"  stopColor="#D32F2F" />
          <stop offset="100%" stopColor="#7F0000" />
        </linearGradient>
        <filter id="glow-r">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      {/* Badge shield */}
      <path
        d="M 60 15 L 95 30 L 95 70 Q 95 105 60 120 Q 25 105 25 70 L 25 30 Z"
        fill="url(#red-g)"
        filter="url(#glow-r)"
        opacity={0.9}
      />
      {/* Crack line across badge */}
      <path
        d="M 42 25 L 55 55 L 48 70 L 68 95 L 80 115"
        stroke="#000" strokeWidth={3} strokeLinecap="round" opacity={0.8}
      />
      <path
        d="M 55 55 L 72 48 L 78 65"
        stroke="#000" strokeWidth={2} strokeLinecap="round" opacity={0.6}
      />
      {/* X mark */}
      <text x={60} y={75} textAnchor="middle" fontSize={28} fill="#FF1744" opacity={0.6}>✕</text>
      {/* Magnifier (detective icon, broken) */}
      <circle cx={58} cy={62} r={18} stroke="#FF5252" strokeWidth={2.5} fill="none" opacity={0.5} />
      <line x1={71} y1={75} x2={82} y2={86} stroke="#FF5252" strokeWidth={3} strokeLinecap="round" opacity={0.5} />
    </svg>
  );
}

/* ─── Stat row ───────────────────────────────────────────────────── */
function StatRow({ label, value, accent }: { label: string; value: string | number; accent: string }) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-white/5 last:border-0">
      <span className="text-sm text-white/50">{label}</span>
      <span className={cn('text-sm font-bold tabular-nums', accent)}>{value}</span>
    </div>
  );
}

/* ─── Main component ─────────────────────────────────────────────── */
export default function CaseResultScreen({
  result,
  caseTitle,
  caseLocation,
  discoveredClues,
  totalClues,
  collectedEvidence,
  playerRank,
  onPlayNext,
  onViewReport,
  onDashboard,
  onTryAgain,
  onReviewEvidence,
  canRetry,
  revealCriminal,
  criminalName,
}: CaseResultScreenProps) {
  const isVictory = result.correct;
  const [show, setShow] = useState(false);
  const [particles] = useState<Particle[]>(() =>
    makeParticles(isVictory ? 50 : 35,
      isVictory ? GOLD_COLORS : [...RED_COLORS, ...SMOKE_COLORS])
  );
  const audioCtxRef = useRef<AudioContext | null>(null);
  const [audioBlocked, setAudioBlocked] = useState(false);

  /* ── Staggered mount ── */
  useEffect(() => {
    const t = setTimeout(() => setShow(true), 80);
    return () => clearTimeout(t);
  }, []);

  /* ── Web Audio tones (no external files needed) ── */
  useEffect(() => {
    if (!show) return;
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      audioCtxRef.current = ctx;

      if (ctx.state === 'suspended') {
        setAudioBlocked(true);
        return;
      }

      playTones(ctx, isVictory);
    } catch {
      // Audio not available
    }
    return () => { audioCtxRef.current?.close(); };
  }, [show, isVictory]);

  const unlockAudio = () => {
    const ctx = audioCtxRef.current;
    if (!ctx) return;
    ctx.resume().then(() => {
      playTones(ctx, isVictory);
      setAudioBlocked(false);
    });
  };

  const clueRate = totalClues > 0 ? Math.round((discoveredClues / totalClues) * 100) : 0;

  const accentColor = isVictory ? '#FFD700' : '#D32F2F';
  const glowColor   = isVictory ? 'rgba(255,215,0,0.4)' : 'rgba(211,47,47,0.4)';

  /* ─────────────────────────────────────────── */
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.6 }}
          className="fixed inset-0 z-[9999] overflow-y-auto"
          style={{
            background: isVictory
              ? 'radial-gradient(ellipse at 50% 20%, #1a1200 0%, #0a0800 40%, #000000 100%)'
              : 'radial-gradient(ellipse at 50% 20%, #1a0000 0%, #0d0000 40%, #000000 100%)',
          }}
        >
          {/* ── Particle field (fixed background layer) ── */}
          <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
            {particles.map(p => (
              <motion.div
                key={p.id}
                className="absolute rounded-full"
                style={{
                  left: `${p.x}%`,
                  bottom: '-20px',
                  width: p.size,
                  height: p.size,
                  backgroundColor: p.color,
                  opacity: p.opacity,
                }}
                animate={{
                  y: [0, -(window.innerHeight + 100)],
                  rotate: [p.rotate, p.rotate + (isVictory ? 360 : 180)],
                  opacity: [p.opacity, p.opacity * 0.3, 0],
                  scale: isVictory
                    ? [1, 1.5, 0.8]
                    : [1, 0.6, 0.2],
                }}
                transition={{
                  duration: p.duration,
                  delay: p.delay,
                  repeat: Infinity,
                  ease: 'easeOut',
                }}
              />
            ))}
          </div>

          {/* ── Light rays / vignette (fixed background layer) ── */}
          {isVictory ? (
            <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
              {[0, 60, 120, 180, 240, 300].map((deg, i) => (
                <motion.div
                  key={i}
                  className="absolute"
                  style={{
                    top: '50%', left: '50%',
                    width: 2, height: '70vh',
                    transformOrigin: '50% 0%',
                    transform: `translateX(-50%) rotate(${deg}deg)`,
                    background: 'linear-gradient(to bottom, rgba(255,215,0,0.12) 0%, transparent 100%)',
                  }}
                  animate={{ opacity: [0.3, 0.7, 0.3] }}
                  transition={{ duration: 3 + i * 0.4, repeat: Infinity, ease: 'easeInOut' }}
                />
              ))}
            </div>
          ) : (
            <motion.div
              className="fixed inset-0 pointer-events-none z-0"
              style={{ background: 'radial-gradient(ellipse at center, transparent 40%, rgba(100,0,0,0.5) 100%)' }}
              animate={{ opacity: [0.5, 0.9, 0.5] }}
              transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
            />
          )}

          {/* ── Scrollable content wrapper ── */}
          <div className="relative z-10 min-h-screen flex items-start justify-center py-8 px-4">

          {/* ── Main card ── */}
          <motion.div
            initial={{ scale: 0.7, opacity: 0, y: 60 }}
            animate={{ scale: 1,   opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1], delay: 0.1 }}
            className="relative w-full max-w-lg rounded-3xl overflow-hidden"
            style={{
              background: isVictory
                ? 'linear-gradient(160deg, #1a1200 0%, #0a0800 60%, #050300 100%)'
                : 'linear-gradient(160deg, #1a0000 0%, #0d0000 60%, #050000 100%)',
              border: `1px solid ${accentColor}30`,
              boxShadow: `0 0 60px ${glowColor}, 0 0 120px ${glowColor.replace('0.4', '0.15')}, inset 0 1px 0 ${accentColor}20`,
            }}
          >
            {/* Top glow bar */}
            <motion.div
              className="h-1 w-full"
              style={{ background: `linear-gradient(90deg, transparent, ${accentColor}, transparent)` }}
              animate={{ opacity: [0.5, 1, 0.5] }}
              transition={{ duration: 2, repeat: Infinity }}
            />

            <div className="p-8 text-center">
              {/* ── Badge / Trophy ── */}
              <motion.div
                initial={{ scale: 0, rotate: -20 }}
                animate={{ scale: 1,  rotate: 0  }}
                transition={{ duration: 0.8, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
                className="flex justify-center mb-5"
              >
                <motion.div
                  animate={isVictory
                    ? { filter: ['drop-shadow(0 0 8px #FFD700)', 'drop-shadow(0 0 24px #FFD700)', 'drop-shadow(0 0 8px #FFD700)'] }
                    : { filter: ['drop-shadow(0 0 8px #D32F2F)', 'drop-shadow(0 0 20px #D32F2F)', 'drop-shadow(0 0 8px #D32F2F)'], rotate: [0, -3, 3, -1, 0] }
                  }
                  transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
                >
                  {isVictory ? <TrophySVG /> : <BrokenBadgeSVG />}
                </motion.div>
              </motion.div>

              {/* ── Main heading ── */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1,  y: 0  }}
                transition={{ duration: 0.5, delay: 0.5 }}
              >
                <motion.h1
                  className="font-black tracking-widest uppercase mb-1"
                  style={{ fontSize: 'clamp(1.8rem, 5vw, 2.6rem)', color: accentColor }}
                  animate={{
                    textShadow: isVictory
                      ? ['0 0 10px #FFD70060', '0 0 40px #FFD700a0', '0 0 10px #FFD70060']
                      : ['0 0 10px #D32F2F60', '0 0 40px #D32F2Fa0', '0 0 10px #D32F2F60'],
                  }}
                  transition={{ duration: 2, repeat: Infinity }}
                >
                  {isVictory ? 'CASE SOLVED!' : 'CASE FAILED!'}
                </motion.h1>

                <p className="text-xs font-bold tracking-[0.3em] uppercase mb-2" style={{ color: `${accentColor}99` }}>
                  {isVictory ? 'CONGRATULATIONS, DETECTIVE!' : 'INVESTIGATION UNSUCCESSFUL!'}
                </p>

                <p className="text-sm text-white/50 mb-6">
                  {isVictory
                    ? 'YOU SUCCESSFULLY IDENTIFIED THE CRIMINAL!'
                    : 'YOU FAILED TO IDENTIFY THE REAL CRIMINAL.'}
                </p>
              </motion.div>

              {/* ── Case title ── */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.7 }}
                className="mb-5 px-4 py-2 rounded-xl border text-sm font-semibold text-white/70"
                style={{ borderColor: `${accentColor}30`, background: `${accentColor}08` }}
              >
                {caseTitle}
                {caseLocation && <span className="text-white/30 ml-2">· {caseLocation}</span>}
              </motion.div>

              {/* ── Explanation ── */}
              {result.explanation && (
                <motion.p
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.8 }}
                  className="text-sm text-white/60 leading-relaxed mb-5 italic px-2"
                >
                  {result.explanation}
                </motion.p>
              )}

              {/* ── Stats ── */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1,  y: 0  }}
                transition={{ delay: 0.9 }}
                className="rounded-2xl p-4 mb-6 text-left"
                style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}
              >
                <StatRow label="Investigation Score"   value={`${result.score} XP`}                    accent={isVictory ? 'text-yellow-400' : 'text-red-400'} />
                <StatRow label="Clues Discovered"      value={`${discoveredClues} / ${totalClues}`}    accent="text-blue-400"   />
                <StatRow label="Clue Coverage"         value={`${clueRate}%`}                           accent="text-cyan-400"   />
                <StatRow label="Evidence Collected"    value={collectedEvidence}                        accent="text-green-400"  />
                <StatRow label="Detective Rank"        value={playerRank || 'Rookie'}                   accent={isVictory ? 'text-yellow-400' : 'text-orange-400'} />
                {!isVictory && !canRetry && revealCriminal && criminalName && (
                  <StatRow label="Real Criminal"       value={criminalName}                             accent="text-red-400"    />
                )}
              </motion.div>

              {/* ── Victory: evidence chain ── */}
              {isVictory && result.clueBreakdown.length > 0 && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 1.1 }}
                  className="mb-6 p-3 rounded-xl text-left"
                  style={{ background: 'rgba(255,215,0,0.05)', border: '1px solid rgba(255,215,0,0.15)' }}
                >
                  <p className="text-xs font-bold uppercase tracking-widest text-yellow-500/70 mb-2">Evidence Chain</p>
                  <ul className="space-y-1">
                    {result.clueBreakdown.slice(0, 4).map((line, i) => (
                      <li key={i} className="text-xs text-white/50 flex gap-2">
                        <span className="text-yellow-500/50 shrink-0">·</span>{line}
                      </li>
                    ))}
                  </ul>
                </motion.div>
              )}

              {/* ── Defeat: missed clues ── */}
              {!isVictory && result.missedClues && result.missedClues.length > 0 && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 1.1 }}
                  className="mb-6 p-3 rounded-xl text-left"
                  style={{ background: 'rgba(211,47,47,0.05)', border: '1px solid rgba(211,47,47,0.15)' }}
                >
                  <p className="text-xs font-bold uppercase tracking-widest text-red-500/70 mb-2">
                    Contradicting Evidence
                  </p>
                  <ul className="space-y-1">
                    {result.missedClues.slice(0, 3).map((line, i) => (
                      <li key={i} className="text-xs text-white/50 flex gap-2">
                        <span className="text-red-500/50 shrink-0">·</span>{line}
                      </li>
                    ))}
                  </ul>
                </motion.div>
              )}

              {/* ── Action buttons ── */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1,  y: 0  }}
                transition={{ delay: 1.2 }}
                className="flex flex-col gap-3"
              >
                {isVictory ? (
                  <>
                    {/* Victory primary */}
                    <motion.button
                      whileHover={{ scale: 1.03 }}
                      whileTap={{ scale: 0.97 }}
                      onClick={onPlayNext}
                      className="w-full py-3.5 rounded-2xl font-bold text-sm tracking-wide uppercase transition-all"
                      style={{
                        background: 'linear-gradient(135deg, #FFD700, #FFC107)',
                        color: '#1a1200',
                        boxShadow: '0 4px 20px rgba(255,215,0,0.4)',
                      }}
                    >
                      ▶ PLAY NEXT CASE
                    </motion.button>
                    <div className="grid grid-cols-2 gap-3">
                      <motion.button
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={onViewReport}
                        className="py-3 rounded-2xl font-semibold text-sm border transition-all"
                        style={{ borderColor: `${accentColor}40`, color: accentColor, background: `${accentColor}10` }}
                      >
                        VIEW REPORT
                      </motion.button>
                      <motion.button
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={onDashboard}
                        className="py-3 rounded-2xl font-semibold text-sm border border-white/15 text-white/60 hover:border-white/30 transition-all"
                      >
                        DASHBOARD
                      </motion.button>
                    </div>
                  </>
                ) : (
                  <>
                    {/* Defeat primary */}
                    {canRetry ? (
                      <motion.button
                        whileHover={{ scale: 1.03 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={onTryAgain}
                        className="w-full py-3.5 rounded-2xl font-bold text-sm tracking-wide uppercase transition-all"
                        style={{
                          background: 'linear-gradient(135deg, #D32F2F, #B71C1C)',
                          color: '#fff',
                          boxShadow: '0 4px 20px rgba(211,47,47,0.4)',
                        }}
                      >
                        🔄 TRY AGAIN
                      </motion.button>
                    ) : (
                      <motion.button
                        whileHover={{ scale: 1.03 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={onPlayNext}
                        className="w-full py-3.5 rounded-2xl font-bold text-sm tracking-wide uppercase transition-all"
                        style={{
                          background: 'linear-gradient(135deg, #333, #222)',
                          color: '#fff',
                          boxShadow: '0 4px 20px rgba(0,0,0,0.5)',
                        }}
                      >
                        ▶ NEW CASE
                      </motion.button>
                    )}
                    <div className="grid grid-cols-2 gap-3">
                      <motion.button
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={onReviewEvidence}
                        className="py-3 rounded-2xl font-semibold text-sm border transition-all"
                        style={{ borderColor: '#D32F2F40', color: '#D32F2F', background: '#D32F2F10' }}
                      >
                        REVIEW EVIDENCE
                      </motion.button>
                      <motion.button
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={onDashboard}
                        className="py-3 rounded-2xl font-semibold text-sm border border-white/15 text-white/60 hover:border-white/30 transition-all"
                      >
                        DASHBOARD
                      </motion.button>
                    </div>
                  </>
                )}
              </motion.div>

              {/* Audio unlock notice */}
              {audioBlocked && (
                <motion.button
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  onClick={unlockAudio}
                  className="mt-4 text-xs text-white/30 hover:text-white/50 underline transition-colors"
                >
                  🔊 Enable sound effects
                </motion.button>
              )}
            </div>

            {/* Bottom glow bar */}
            <motion.div
              className="h-px w-full"
              style={{ background: `linear-gradient(90deg, transparent, ${accentColor}60, transparent)` }}
              animate={{ opacity: [0.3, 0.8, 0.3] }}
              transition={{ duration: 2.5, repeat: Infinity, delay: 1 }}
            />
          </motion.div>

          {/* close scrollable content wrapper */}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ─── Web Audio tone synthesis ───────────────────────────────────── */
function playTones(ctx: AudioContext, isVictory: boolean) {
  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.18, now);
  master.connect(ctx.destination);

  if (isVictory) {
    // Ascending triumphant chord: C4 E4 G4 C5
    [[261.6, 0], [329.6, 0.12], [392, 0.24], [523.2, 0.4], [659.3, 0.6]].forEach(([freq, t]) => {
      const osc  = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + t);
      gain.gain.setValueAtTime(0, now + t);
      gain.gain.linearRampToValueAtTime(0.4, now + t + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + t + 1.8);
      osc.connect(gain);
      gain.connect(master);
      osc.start(now + t);
      osc.stop(now + t + 2);
    });
  } else {
    // Descending dissonant tones
    [[440, 0], [415.3, 0.3], [370, 0.7], [311.1, 1.2]].forEach(([freq, t]) => {
      const osc  = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + t);
      gain.gain.setValueAtTime(0, now + t);
      gain.gain.linearRampToValueAtTime(0.2, now + t + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + t + 1.5);
      osc.connect(gain);
      gain.connect(master);
      osc.start(now + t);
      osc.stop(now + t + 2);
    });
  }
}
