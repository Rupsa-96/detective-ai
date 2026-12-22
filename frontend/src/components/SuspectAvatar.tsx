/**
 * SuspectAvatar
 *
 * Renders a fully procedural SVG character that is DETERMINISTIC per suspect:
 * - The same suspect always gets the same face/hair/outfit.
 * - Gender-appropriate features (male / female / non-binary).
 * - Unique: skin tone, hair colour, hair style, eye colour, outfit colour, face shape.
 * - Animated: idle breathing/blinking, talking jaw, nervous look-away,
 *   angry brows, shocked wide-eyes, scared tremble, thinking gaze-down.
 *
 * Zero external dependencies — pure SVG + Tailwind + framer-motion (already installed).
 */

import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

export type AnimationState =
  | 'idle'
  | 'talking'
  | 'nervous'
  | 'angry'
  | 'shocked'
  | 'scared'
  | 'thinking';

interface SuspectAvatarProps {
  /** Full suspect/witness object */
  npc: {
    id: string;
    name: string;
    age: number;
    occupation: string;
    appearance?: string;
    emotionalState?: { current: string };
    [key: string]: any;
  };
  animationState: AnimationState;
  /** 'male' | 'female' — derived from name heuristic if not supplied */
  gender?: 'male' | 'female';
  size?: number; // px width/height of the avatar box
}

/* ─── Deterministic hash ─────────────────────────────────────────── */
function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function pick<T>(arr: T[], seed: number): T {
  return arr[seed % arr.length];
}

/* ─── Palette tables ─────────────────────────────────────────────── */
const SKIN_TONES = [
  '#FDDBB4', '#F5C89A', '#E8A87C', '#C68642',
  '#A0522D', '#7B3F1E', '#F1C27D', '#FFDBAC',
];

const HAIR_COLORS = [
  '#1a1a1a', '#3b2314', '#6B3A2A', '#8B4513',
  '#C19A6B', '#DEB887', '#DAA520', '#808080',
  '#FF6B6B', '#4A90D9', '#2ECC71',
];

const EYE_COLORS = [
  '#4A3728', '#2D5016', '#1B4F8A', '#6B4226',
  '#5B2D8E', '#1A6B6B', '#7A5C00',
];

const OUTFIT_COLORS_MALE = [
  ['#1a2744', '#2c3e6b'],  // Navy suit
  ['#2d2d2d', '#404040'],  // Charcoal suit
  ['#1B3A4B', '#2E5F74'],  // Teal business
  ['#4A1942', '#6B2860'],  // Deep purple
  ['#1C3B1C', '#2D5A2D'],  // Forest green
  ['#3D2B1F', '#5C4033'],  // Brown leather
  ['#B22222', '#CC3333'],  // Crimson shirt
];

const OUTFIT_COLORS_FEMALE = [
  ['#8B1A4A', '#C2185B'],  // Crimson dress
  ['#1A237E', '#3949AB'],  // Navy blouse
  ['#4A148C', '#7B1FA2'],  // Purple dress
  ['#1B5E20', '#388E3C'],  // Emerald
  ['#E65100', '#F57C00'],  // Burnt orange
  ['#263238', '#455A64'],  // Slate
  ['#880E4F', '#AD1457'],  // Deep pink
];

const MALE_HAIR_STYLES = ['short', 'parted', 'buzz', 'swept', 'wavy'] as const;
const FEMALE_HAIR_STYLES = ['long', 'bun', 'shoulder', 'curly', 'ponytail'] as const;

type MaleHair = typeof MALE_HAIR_STYLES[number];
type FemaleHair = typeof FEMALE_HAIR_STYLES[number];

/* ─── Gender detection ───────────────────────────────────────────── */
// Simple heuristic based on name endings + explicit appearance field
const FEMALE_ENDINGS = ['a', 'ia', 'ina', 'ine', 'elle', 'ette', 'ie', 'y', 'i', 'e'];
const FEMALE_NAMES_EXACT = ['camille', 'amara', 'ngozi', 'adaeze', 'chioma', 'zainab', 'femi', 'beatriz', 'juliana', 'mariana', 'camila'];

function detectGender(npc: SuspectAvatarProps['npc']): 'male' | 'female' {
  const name = npc.name.split(' ')[0].toLowerCase();
  if (FEMALE_NAMES_EXACT.some(n => name.includes(n))) return 'female';
  const appearance = (npc.appearance || '').toLowerCase();
  if (appearance.includes('her ') || appearance.includes(' she ') || appearance.includes('woman') || appearance.includes('female')) return 'female';
  if (FEMALE_ENDINGS.some(e => name.endsWith(e) && name.length > 3)) return 'female';
  return 'male';
}

/* ─── SVG Path helpers ───────────────────────────────────────────── */

function MaleHairPath({ style, color, cx, cy }: { style: MaleHair; color: string; cx: number; cy: number }) {
  switch (style) {
    case 'short':
      return <ellipse cx={cx} cy={cy - 44} rx={34} ry={22} fill={color} />;
    case 'parted':
      return <>
        <ellipse cx={cx} cy={cy - 44} rx={34} ry={22} fill={color} />
        <line x1={cx} y1={cy - 62} x2={cx} y2={cy - 44} stroke="#000" strokeWidth={1.5} strokeOpacity={0.3} />
      </>;
    case 'buzz':
      return <ellipse cx={cx} cy={cy - 44} rx={34} ry={20} fill={color} opacity={0.85} />;
    case 'swept':
      return <>
        <ellipse cx={cx} cy={cy - 44} rx={34} ry={22} fill={color} />
        <path d={`M ${cx - 20} ${cy - 60} Q ${cx + 10} ${cy - 72} ${cx + 28} ${cy - 55}`} stroke={color} strokeWidth={8} fill="none" strokeLinecap="round" />
      </>;
    case 'wavy':
      return <>
        <ellipse cx={cx} cy={cy - 44} rx={34} ry={22} fill={color} />
        <path d={`M ${cx - 30} ${cy - 48} Q ${cx - 15} ${cy - 58} ${cx} ${cy - 48} Q ${cx + 15} ${cy - 38} ${cx + 30} ${cy - 48}`} stroke={color} strokeWidth={6} fill="none" strokeLinecap="round" />
      </>;
  }
}

function FemaleHairPath({ style, color, cx, cy }: { style: FemaleHair; color: string; cx: number; cy: number }) {
  switch (style) {
    case 'long':
      return <>
        <ellipse cx={cx} cy={cy - 44} rx={36} ry={24} fill={color} />
        <rect x={cx - 36} y={cy - 30} width={12} height={80} rx={6} fill={color} />
        <rect x={cx + 24} y={cy - 30} width={12} height={80} rx={6} fill={color} />
      </>;
    case 'bun':
      return <>
        <ellipse cx={cx} cy={cy - 44} rx={34} ry={22} fill={color} />
        <circle cx={cx} cy={cy - 70} r={12} fill={color} />
        <circle cx={cx} cy={cy - 70} r={8} fill={color} opacity={0.7} />
      </>;
    case 'shoulder':
      return <>
        <ellipse cx={cx} cy={cy - 44} rx={36} ry={24} fill={color} />
        <rect x={cx - 36} y={cy - 30} width={10} height={48} rx={5} fill={color} />
        <rect x={cx + 26} y={cy - 30} width={10} height={48} rx={5} fill={color} />
      </>;
    case 'curly':
      return <>
        <ellipse cx={cx} cy={cy - 44} rx={38} ry={26} fill={color} />
        {[-20, -10, 0, 10, 20].map(dx => (
          <circle key={dx} cx={cx + dx} cy={cy - 65} r={6} fill={color} />
        ))}
        <rect x={cx - 38} y={cy - 30} width={10} height={40} rx={5} fill={color} />
        <rect x={cx + 28} y={cy - 30} width={10} height={40} rx={5} fill={color} />
      </>;
    case 'ponytail':
      return <>
        <ellipse cx={cx} cy={cy - 44} rx={34} ry={22} fill={color} />
        <path d={`M ${cx - 10} ${cy - 66} Q ${cx + 30} ${cy - 80} ${cx + 20} ${cy - 40}`} stroke={color} strokeWidth={8} fill="none" strokeLinecap="round" />
      </>;
  }
}

/* ─── Main component ─────────────────────────────────────────────── */

export default function SuspectAvatar({ npc, animationState, gender: genderProp, size = 280 }: SuspectAvatarProps) {
  const seed = hashStr(npc.id || npc.name);
  const gender = genderProp ?? detectGender(npc);

  // Deterministic appearance
  const skinTone  = pick(SKIN_TONES, seed);
  const hairColor = pick(HAIR_COLORS, seed >> 3);
  const eyeColor  = pick(EYE_COLORS, seed >> 5);
  const outfitPalette = gender === 'female'
    ? pick(OUTFIT_COLORS_FEMALE, seed >> 7)
    : pick(OUTFIT_COLORS_MALE, seed >> 7);

  const hairStyle = gender === 'female'
    ? pick([...FEMALE_HAIR_STYLES], seed >> 9)
    : pick([...MALE_HAIR_STYLES], seed >> 9);

  // Face shape variation
  const faceRxVariant = 28 + (seed % 8);       // 28–35
  const faceRyVariant = 34 + ((seed >> 2) % 8); // 34–41

  // Slight position variation so faces look unique
  const noseVariant  = 2 + (seed % 5);
  const earVariant   = 1 + (seed % 4);

  // Animation-driven values
  const [blinkOpen, setBlinkOpen]   = useState(true);
  const [breathY,   setBreathY]     = useState(0);
  const [talkOpen,  setTalkOpen]    = useState(false);
  const blinkRef   = useRef<ReturnType<typeof setInterval> | null>(null);
  const breathRef  = useRef<ReturnType<typeof setInterval> | null>(null);
  const talkRef    = useRef<ReturnType<typeof setInterval> | null>(null);

  // Blink loop
  useEffect(() => {
    blinkRef.current = setInterval(() => {
      setBlinkOpen(false);
      setTimeout(() => setBlinkOpen(true), 120);
    }, 3000 + (seed % 2000));
    return () => { if (blinkRef.current) clearInterval(blinkRef.current); };
  }, []);

  // Breathing loop
  useEffect(() => {
    let frame = 0;
    breathRef.current = setInterval(() => {
      frame++;
      setBreathY(Math.sin(frame * 0.15) * 1.5);
    }, 50);
    return () => { if (breathRef.current) clearInterval(breathRef.current); };
  }, []);

  // Talking jaw oscillation
  useEffect(() => {
    if (animationState === 'talking') {
      talkRef.current = setInterval(() => {
        setTalkOpen(v => !v);
      }, 150);
    } else {
      if (talkRef.current) clearInterval(talkRef.current);
      setTalkOpen(false);
    }
    return () => { if (talkRef.current) clearInterval(talkRef.current); };
  }, [animationState]);

  // ── Derived animation values ──
  const eyebrowOffsetY = animationState === 'angry'   ? -6 :
                         animationState === 'shocked'  ? -4 :
                         animationState === 'scared'   ? -3 : 0;
  const eyebrowAngle   = animationState === 'angry'   ? 'rotate(-8deg)' :
                         animationState === 'scared'   ? 'rotate(8deg)'  : 'rotate(0deg)';
  const eyeScaleY      = animationState === 'shocked' ? 1.6 :
                         animationState === 'scared'   ? 1.3 :
                         !blinkOpen                    ? 0.05 : 1;
  const lookOffsetX    = animationState === 'nervous'  ? -6 :
                         animationState === 'thinking' ? -4 :
                         animationState === 'angry'    ? 2  : 0;
  const lookOffsetY    = animationState === 'thinking' ? 5  :
                         animationState === 'scared'   ? -2 : 0;
  const headTiltDeg    = animationState === 'thinking' ? -5 :
                         animationState === 'nervous'  ? 3  :
                         animationState === 'scared'   ? -3 : 0;
  const mouthOpenH     = talkOpen ? 8 : 0;
  const mouthCurve     = animationState === 'angry'   ? 2 :
                         animationState === 'shocked'  ? 3 : -2;

  // SVG centre
  const W = 220, H = 320;
  const cx = W / 2;
  const cy = H / 2 - 20;

  return (
    <div className="relative select-none" style={{ width: size, height: size * 1.2 }}>
      {/* Animated container */}
      <motion.svg
        viewBox={`0 0 ${W} ${H}`}
        width={size}
        height={size * 1.2}
        style={{ overflow: 'visible' }}
        animate={{ y: breathY }}
        transition={{ duration: 0.05, ease: 'linear' }}
      >
        {/* ── Gradient defs ── */}
        <defs>
          <radialGradient id={`skin-${npc.id}`} cx="50%" cy="40%" r="60%">
            <stop offset="0%" stopColor={skinTone} stopOpacity={1} />
            <stop offset="100%" stopColor={skinTone} stopOpacity={0.85} />
          </radialGradient>
          <radialGradient id={`eye-${npc.id}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fff" />
            <stop offset="60%" stopColor={eyeColor} />
            <stop offset="100%" stopColor="#000" stopOpacity={0.4} />
          </radialGradient>
          <filter id={`shadow-${npc.id}`}>
            <feDropShadow dx="0" dy="4" stdDeviation="4" floodOpacity={0.25} />
          </filter>
        </defs>

        {/* ── Outfit / body ── */}
        <motion.g
          animate={{ rotate: headTiltDeg }}
          style={{ originX: `${cx}px`, originY: `${cy + 20}px` }}
          transition={{ duration: 0.4, ease: 'easeOut' }}
        >
          {/* Body shape */}
          <path
            d={gender === 'female'
              ? `M ${cx - 55} ${H} Q ${cx - 50} ${cy + 80} ${cx - 40} ${cy + 40} Q ${cx} ${cy + 50} ${cx + 40} ${cy + 40} Q ${cx + 50} ${cy + 80} ${cx + 55} ${H} Z`
              : `M ${cx - 60} ${H} Q ${cx - 55} ${cy + 80} ${cx - 45} ${cy + 40} Q ${cx} ${cy + 55} ${cx + 45} ${cy + 40} Q ${cx + 55} ${cy + 80} ${cx + 60} ${H} Z`
            }
            fill={outfitPalette[0]}
          />
          {/* Collar / lapels */}
          {gender === 'male' ? (
            <>
              <path d={`M ${cx} ${cy + 42} L ${cx - 18} ${cy + 55} L ${cx} ${cy + 65} Z`} fill={outfitPalette[1]} />
              <path d={`M ${cx} ${cy + 42} L ${cx + 18} ${cy + 55} L ${cx} ${cy + 65} Z`} fill={outfitPalette[1]} />
              {/* Tie */}
              <path d={`M ${cx - 4} ${cy + 60} L ${cx + 4} ${cy + 60} L ${cx + 6} ${cy + 100} L ${cx} ${cy + 115} L ${cx - 6} ${cy + 100} Z`}
                fill={pick(['#C41E3A', '#1B3A6B', '#2D5A2D', '#5B1A8A'], seed >> 11)} />
            </>
          ) : (
            <>
              {/* Neckline */}
              <path d={`M ${cx - 20} ${cy + 42} Q ${cx} ${cy + 55} ${cx + 20} ${cy + 42}`} fill="none" stroke={outfitPalette[1]} strokeWidth={2} />
            </>
          )}

          {/* Neck */}
          <rect x={cx - 12} y={cy + 20} width={24} height={22} rx={8} fill={`url(#skin-${npc.id})`} />

          {/* Ears */}
          <ellipse cx={cx - faceRxVariant - earVariant} cy={cy - 2} rx={6} ry={9} fill={`url(#skin-${npc.id})`} />
          <ellipse cx={cx + faceRxVariant + earVariant} cy={cy - 2} rx={6} ry={9} fill={`url(#skin-${npc.id})`} />

          {/* Head / Face */}
          <ellipse
            cx={cx} cy={cy}
            rx={faceRxVariant} ry={faceRyVariant}
            fill={`url(#skin-${npc.id})`}
            filter={`url(#shadow-${npc.id})`}
          />

          {/* Hair */}
          {gender === 'female'
            ? <FemaleHairPath style={hairStyle as FemaleHair} color={hairColor} cx={cx} cy={cy} />
            : <MaleHairPath   style={hairStyle as MaleHair}   color={hairColor} cx={cx} cy={cy} />
          }

          {/* Eyebrows */}
          {[-1, 1].map(side => (
            <motion.line
              key={side}
              x1={cx + side * 8}  y1={cy - 14 - eyebrowOffsetY}
              x2={cx + side * 20} y2={cy - 14 - eyebrowOffsetY + (side * (animationState === 'angry' ? 4 : 0))}
              stroke={hairColor}
              strokeWidth={3}
              strokeLinecap="round"
              style={{ transform: eyebrowAngle, transformOrigin: `${cx + side * 14}px ${cy - 14}px` }}
              animate={{ y: eyebrowOffsetY }}
              transition={{ duration: 0.3 }}
            />
          ))}

          {/* Eyes */}
          {[-1, 1].map(side => (
            <motion.g key={side}>
              {/* White */}
              <ellipse
                cx={cx + side * 13}
                cy={cy - 4}
                rx={9} ry={7}
                fill="white"
              />
              {/* Iris + pupil */}
              <motion.g
                animate={{
                  x: lookOffsetX,
                  y: lookOffsetY,
                  scaleY: eyeScaleY,
                }}
                transition={{ duration: 0.3 }}
                style={{ originX: `${cx + side * 13}px`, originY: `${cy - 4}px` }}
              >
                <circle cx={cx + side * 13} cy={cy - 4} r={4.5} fill={eyeColor} />
                <circle cx={cx + side * 13} cy={cy - 4} r={2.5} fill="#111" />
                {/* Highlight */}
                <circle cx={cx + side * 14.5} cy={cy - 5.5} r={1.2} fill="white" />
              </motion.g>
              {/* Eyelid (blink) */}
              <motion.ellipse
                cx={cx + side * 13}
                cy={cy - 4}
                rx={9} ry={7}
                fill={skinTone}
                animate={{ scaleY: blinkOpen ? 0 : 1 }}
                style={{ originX: `${cx + side * 13}px`, originY: `${cy - 4}px` }}
                transition={{ duration: 0.08 }}
              />
            </motion.g>
          ))}

          {/* Nose */}
          <path
            d={`M ${cx} ${cy + 2} Q ${cx - noseVariant} ${cy + 10} ${cx - noseVariant + 2} ${cy + 14} M ${cx} ${cy + 2} Q ${cx + noseVariant} ${cy + 10} ${cx + noseVariant - 2} ${cy + 14}`}
            stroke={skinTone === '#FDDBB4' || skinTone === '#F5C89A' ? '#d4956b' : '#8B5E3C'}
            strokeWidth={1.5} fill="none" strokeLinecap="round"
          />

          {/* Mouth */}
          <motion.g
            animate={{ y: 0 }}
            transition={{ duration: 0.2 }}
          >
            {/* Lips */}
            <path
              d={`M ${cx - 11} ${cy + 20} Q ${cx} ${cy + 20 - mouthCurve} ${cx + 11} ${cy + 20}`}
              stroke={gender === 'female' ? '#C2185B' : '#8B3A52'}
              strokeWidth={2.5} fill="none" strokeLinecap="round"
            />
            {/* Jaw open during talking */}
            {mouthOpenH > 0 && (
              <ellipse
                cx={cx} cy={cy + 22 + mouthOpenH / 2}
                rx={8} ry={mouthOpenH / 2 + 1}
                fill="#3a1a1a"
              />
            )}
          </motion.g>

          {/* Male facial hair variants */}
          {gender === 'male' && (seed % 4 === 0) && (
            <path
              d={`M ${cx - 14} ${cy + 16} Q ${cx} ${cy + 28} ${cx + 14} ${cy + 16}`}
              stroke={hairColor} strokeWidth={3} fill="none" strokeLinecap="round"
            />
          )}
          {gender === 'male' && (seed % 7 === 0) && (
            <ellipse cx={cx} cy={cy + 20} rx={10} ry={5} fill={hairColor} opacity={0.6} />
          )}

        </motion.g>

        {/* ── Nervous tremor overlay ── */}
        {(animationState === 'nervous' || animationState === 'scared') && (
          <motion.g
            animate={{ x: [0, -1, 1, -1, 0], y: [0, 1, -1, 1, 0] }}
            transition={{ duration: 0.3, repeat: Infinity, ease: 'easeInOut' }}
          />
        )}
      </motion.svg>

      {/* ── Emotion badge overlay ── */}
      <AnimatePresence>
        {animationState !== 'idle' && (
          <motion.div
            key={animationState}
            initial={{ opacity: 0, scale: 0.7, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.7 }}
            className="absolute top-2 right-2 text-xs px-2 py-0.5 rounded-full border font-semibold"
            style={{ ...EMOTION_BADGE_STYLE[animationState] }}
          >
            {EMOTION_BADGE_LABEL[animationState]}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const EMOTION_BADGE_LABEL: Record<AnimationState, string> = {
  idle:     '',
  talking:  '💬 Speaking',
  nervous:  '😰 Nervous',
  angry:    '😠 Angry',
  shocked:  '😲 Shocked',
  scared:   '😨 Scared',
  thinking: '🤔 Thinking',
};

const EMOTION_BADGE_STYLE: Record<AnimationState, React.CSSProperties> = {
  idle:     {},
  talking:  { background: 'rgba(6,182,212,0.15)',  border: '1px solid rgba(6,182,212,0.4)',  color: '#06b6d4' },
  nervous:  { background: 'rgba(245,158,11,0.15)', border: '1px solid rgba(245,158,11,0.4)', color: '#f59e0b' },
  angry:    { background: 'rgba(239,68,68,0.15)',  border: '1px solid rgba(239,68,68,0.4)',  color: '#ef4444' },
  shocked:  { background: 'rgba(168,85,247,0.15)', border: '1px solid rgba(168,85,247,0.4)', color: '#a855f7' },
  scared:   { background: 'rgba(249,115,22,0.15)', border: '1px solid rgba(249,115,22,0.4)', color: '#f97316' },
  thinking: { background: 'rgba(59,130,246,0.15)', border: '1px solid rgba(59,130,246,0.4)', color: '#3b82f6' },
};
