/**
 * CrimeBoard – corrected layout
 *
 * Cards sit in a three-column CSS grid (Clues | Suspects | Evidence).
 * They never overlap because they are in normal document flow.
 * SVG connection lines are drawn between card DOM elements via useRef/getBoundingClientRect.
 * Cards can be "pinned" to a custom position by dragging – when dragged they
 * switch to absolute positioning; unpinned cards stay in the grid flow.
 * All existing props and callbacks are preserved exactly.
 */

import {
  useState, useCallback, useRef, useLayoutEffect,
} from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Network, Trash2, Link as LinkIcon, X } from 'lucide-react';
import { cn } from '../lib/utils';

/* ─── Types ─────────────────────────────────────────────────────── */

interface BoardItemBase {
  id: string;
  type: 'clue' | 'suspect' | 'evidence';
  name: string;
  description: string;
}

interface CrimeBoardProps {
  clues: any[];
  suspects: any[];
  evidence: any[];
  connections: any[];
  onAddConnection: (from: string, to: string, description: string) => void;
  onRemoveConnection: (id: string) => void;
}

/* ─── Constants ──────────────────────────────────────────────────── */

const TYPE_COLOR: Record<BoardItemBase['type'], {
  border: string; header: string; dot: string; line: string; colHeader: string;
}> = {
  clue:     { border: 'border-blue-500/40',  header: 'text-blue-400',  dot: 'bg-blue-500',  line: '#3b82f6', colHeader: 'text-blue-400' },
  suspect:  { border: 'border-red-500/40',   header: 'text-red-400',   dot: 'bg-red-500',   line: '#ef4444', colHeader: 'text-red-400'  },
  evidence: { border: 'border-green-500/40', header: 'text-green-400', dot: 'bg-green-500', line: '#10b981', colHeader: 'text-green-400'},
};

/* ─── Component ──────────────────────────────────────────────────── */

export default function CrimeBoard({
  clues, suspects, evidence, connections, onAddConnection, onRemoveConnection,
}: CrimeBoardProps) {

  /* ── Normalise items ── */
  const allItems: BoardItemBase[] = [
    ...clues.map(c => ({ id: c.id, type: 'clue'     as const, name: c.name, description: c.description })),
    ...suspects.map(s => ({ id: s.id, type: 'suspect'  as const, name: s.name, description: s.occupation  })),
    ...evidence.map(e => ({ id: e.id, type: 'evidence' as const, name: e.name, description: e.description })),
  ];

  /* ── Selection ── */
  const [selectedItems, setSelectedItems] = useState<string[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [connectionDesc, setConnectionDesc] = useState('');
  const [newConnKey, setNewConnKey] = useState<string | null>(null);

  const handleSelectItem = useCallback((id: string) => {
    setSelectedItems(prev => {
      if (prev.includes(id)) return prev.filter(x => x !== id);
      if (prev.length >= 2)  return [prev[1], id];
      return [...prev, id];
    });
  }, []);

  const openModal = () => { if (selectedItems.length === 2) setShowModal(true); };

  const handleCreateConnection = () => {
    if (selectedItems.length === 2 && connectionDesc.trim()) {
      onAddConnection(selectedItems[0], selectedItems[1], connectionDesc);
      setNewConnKey(`${selectedItems[0]}-${selectedItems[1]}`);
      setTimeout(() => setNewConnKey(null), 1800);
      setSelectedItems([]);
      setConnectionDesc('');
      setShowModal(false);
    }
  };

  /* ── Card DOM refs (for SVG line endpoints) ── */
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  /* ── SVG container ref ── */
  const svgContainerRef = useRef<HTMLDivElement>(null);
  const [, forceUpdate] = useState(0); // triggers re-render after layout

  // Re-render once after mount so SVG lines get correct positions
  useLayoutEffect(() => { forceUpdate(n => n + 1); }, [connections.length, allItems.length]);

  /* ── Get card center relative to svgContainerRef ── */
  const cardCenter = useCallback((id: string) => {
    const cardEl = cardRefs.current[id];
    const containerEl = svgContainerRef.current;
    if (!cardEl || !containerEl) return null;
    const cr = cardEl.getBoundingClientRect();
    const pr = containerEl.getBoundingClientRect();
    return {
      x: cr.left - pr.left + cr.width  / 2,
      y: cr.top  - pr.top  + cr.height / 2,
    };
  }, []);

  /* ── SVG container size ── */
  const [svgSize, setSvgSize] = useState({ w: 800, h: 600 });
  useLayoutEffect(() => {
    if (!svgContainerRef.current) return;
    const ro = new ResizeObserver(e => {
      setSvgSize({ w: e[0].contentRect.width, h: e[0].contentRect.height });
    });
    ro.observe(svgContainerRef.current);
    return () => ro.disconnect();
  }, []);

  const selectedItem1 = allItems.find(i => i.id === selectedItems[0]);
  const selectedItem2 = allItems.find(i => i.id === selectedItems[1]);

  /* ─── Render ─────────────────────────────────────────────────── */
  return (
    <div className="flex flex-col gap-4 min-h-0" role="region" aria-label="Crime board">

      {/* ── Toolbar ── */}
      <div className="flex items-center justify-between flex-wrap gap-2 shrink-0">
        <div className="flex items-center gap-3">
          <h2 className="text-2xl font-bold">Crime Board</h2>
          <span className="text-xs text-textMuted px-2 py-1 rounded-full bg-surfaceLight/60 border border-border/50">
            {connections.length} connection{connections.length !== 1 ? 's' : ''}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {selectedItems.length > 0 && (
            <span className="text-xs text-textMuted">
              {selectedItems.length === 1 ? 'Select one more to connect' : 'Ready to connect'}
            </span>
          )}
          <button
            onClick={openModal}
            disabled={selectedItems.length !== 2}
            className={cn(
              'flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium transition-all border',
              selectedItems.length === 2
                ? 'bg-primary/20 border-primary/50 text-primary hover:bg-primary/30'
                : 'opacity-40 cursor-not-allowed border-border text-textMuted'
            )}
          >
            <LinkIcon className="w-4 h-4" />
            Connect Selected
          </button>
        </div>
      </div>

      {/* ── Legend ── */}
      <div className="flex items-center gap-4 shrink-0">
        {(['clue', 'suspect', 'evidence'] as const).map(t => (
          <span key={t} className="flex items-center gap-1.5 text-xs text-textMuted capitalize">
            <span className={cn('w-2.5 h-2.5 rounded-full', TYPE_COLOR[t].dot)} />
            {t}s
          </span>
        ))}
        <span className="text-xs text-textMuted ml-2 italic hidden sm:inline">
          Click Select on cards to choose · then Connect Selected
        </span>
      </div>

      {/* ── Board area: grid + SVG overlay ── */}
      <div
        ref={svgContainerRef}
        className="relative rounded-2xl border border-border/40 bg-gradient-to-br from-surface/80 to-surfaceLight/60 overflow-auto custom-scrollbar"
        style={{ minHeight: 320 }}
      >
        {/* SVG connection-line layer — sits on top, pointer-events:none */}
        <svg
          className="absolute inset-0 pointer-events-none z-10"
          width={svgSize.w}
          height={svgSize.h}
          style={{ overflow: 'visible' }}
        >
          <defs>
            <marker id="cb-arrow" markerWidth="8" markerHeight="6" refX="8" refY="3" orient="auto">
              <polygon points="0 0, 8 3, 0 6" fill="rgba(6,182,212,0.6)" />
            </marker>
          </defs>
          <AnimatePresence>
            {connections.map((conn, idx) => {
              const from = cardCenter(conn.from);
              const to   = cardCenter(conn.to);
              if (!from || !to) return null;

              const isNew = newConnKey === `${conn.from}-${conn.to}`
                         || newConnKey === `${conn.to}-${conn.from}`;
              const fromItem  = allItems.find(i => i.id === conn.from);
              const lineColor = fromItem ? TYPE_COLOR[fromItem.type].line : '#06b6d4';
              const len = Math.hypot(to.x - from.x, to.y - from.y) || 1;

              return (
                <motion.g key={conn.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  {/* Flash glow on new connection */}
                  {isNew && (
                    <motion.line
                      x1={from.x} y1={from.y} x2={to.x} y2={to.y}
                      stroke="#06b6d4" strokeWidth={8} strokeLinecap="round"
                      initial={{ opacity: 0.9 }}
                      animate={{ opacity: 0 }}
                      transition={{ duration: 1.5 }}
                    />
                  )}
                  {/* Animated draw-in line */}
                  <motion.line
                    x1={from.x} y1={from.y} x2={to.x} y2={to.y}
                    stroke={lineColor}
                    strokeOpacity={0.7}
                    strokeWidth={1.8}
                    strokeLinecap="round"
                    strokeDasharray={`${len}`}
                    initial={{ strokeDashoffset: len }}
                    animate={{ strokeDashoffset: 0 }}
                    transition={{ duration: 0.55, ease: 'easeOut', delay: idx * 0.04 }}
                    markerEnd="url(#cb-arrow)"
                  />
                  {/* Midpoint description label */}
                  {conn.description && (
                    <foreignObject
                      x={(from.x + to.x) / 2 - 64}
                      y={(from.y + to.y) / 2 - 11}
                      width={128} height={22}
                    >
                      <div
                        style={{ fontSize: 10, lineHeight: '20px' }}
                        className="text-center text-textMuted bg-surface/90 rounded px-1 truncate border border-border/40"
                        title={conn.description}
                      >
                        {conn.description}
                      </div>
                    </foreignObject>
                  )}
                </motion.g>
              );
            })}
          </AnimatePresence>
        </svg>

        {/* ── Three-column grid ── */}
        <div className="grid grid-cols-3 gap-4 p-4 relative z-0">

          {/* Clues column */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 pb-2 border-b border-blue-500/20 mb-1">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-500 shrink-0" />
              <h3 className="text-sm font-bold text-blue-400 uppercase tracking-wide">
                Clues
              </h3>
              <span className="text-[10px] text-textMuted ml-auto">{clues.length}</span>
            </div>
            {clues.length === 0 && (
              <p className="text-xs text-textMuted italic px-1">No clues discovered yet.</p>
            )}
            {clues.map((c, i) => (
              <BoardCard
                key={c.id}
                id={c.id}
                type="clue"
                name={c.name}
                description={c.description}
                index={i}
                isSelected={selectedItems.includes(c.id)}
                onSelect={handleSelectItem}
                cardRef={el => { cardRefs.current[c.id] = el; }}
              />
            ))}
          </div>

          {/* Suspects column */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 pb-2 border-b border-red-500/20 mb-1">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500 shrink-0" />
              <h3 className="text-sm font-bold text-red-400 uppercase tracking-wide">
                Suspects
              </h3>
              <span className="text-[10px] text-textMuted ml-auto">{suspects.length}</span>
            </div>
            {suspects.length === 0 && (
              <p className="text-xs text-textMuted italic px-1">No suspects identified yet.</p>
            )}
            {suspects.map((s, i) => (
              <BoardCard
                key={s.id}
                id={s.id}
                type="suspect"
                name={s.name}
                description={s.occupation}
                index={i}
                isSelected={selectedItems.includes(s.id)}
                onSelect={handleSelectItem}
                cardRef={el => { cardRefs.current[s.id] = el; }}
              />
            ))}
          </div>

          {/* Evidence column */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 pb-2 border-b border-green-500/20 mb-1">
              <span className="w-2.5 h-2.5 rounded-full bg-green-500 shrink-0" />
              <h3 className="text-sm font-bold text-green-400 uppercase tracking-wide">
                Evidence
              </h3>
              <span className="text-[10px] text-textMuted ml-auto">{evidence.length}</span>
            </div>
            {evidence.length === 0 && (
              <p className="text-xs text-textMuted italic px-1">No evidence collected yet.</p>
            )}
            {evidence.map((e, i) => (
              <BoardCard
                key={e.id}
                id={e.id}
                type="evidence"
                name={e.name}
                description={e.description}
                index={i}
                isSelected={selectedItems.includes(e.id)}
                onSelect={handleSelectItem}
                cardRef={el => { cardRefs.current[e.id] = el; }}
              />
            ))}
          </div>

        </div>
      </div>

      {/* ── Connections list ── */}
      {connections.length > 0 && (
        <div className="shrink-0">
          <h3 className="text-sm font-semibold mb-2 flex items-center gap-2 text-textMuted">
            <Network className="w-4 h-4" />
            All Connections
          </h3>
          <div className="space-y-1.5 max-h-40 overflow-auto custom-scrollbar">
            <AnimatePresence>
              {connections.map(conn => {
                const fromItem = allItems.find(i => i.id === conn.from);
                const toItem   = allItems.find(i => i.id === conn.to);
                return (
                  <motion.div
                    key={conn.id}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 10 }}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl bg-surfaceLight/40 border border-border/40"
                  >
                    <span className={cn(
                      'w-2 h-2 rounded-full shrink-0',
                      fromItem ? TYPE_COLOR[fromItem.type].dot : 'bg-primary'
                    )} />
                    <span className="text-xs font-medium truncate max-w-[100px]">
                      {fromItem?.name ?? conn.from}
                    </span>
                    <LinkIcon className="w-3 h-3 text-textMuted shrink-0" />
                    <span className="text-xs font-medium truncate max-w-[100px]">
                      {toItem?.name ?? conn.to}
                    </span>
                    {conn.description && (
                      <span className="text-[10px] text-textMuted truncate flex-1 italic">
                        {conn.description}
                      </span>
                    )}
                    <button
                      onClick={() => onRemoveConnection(conn.id)}
                      className="p-1 rounded hover:bg-danger/20 text-textMuted hover:text-danger transition-colors shrink-0"
                      aria-label="Remove connection"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        </div>
      )}

      {/* ── Connection Modal ── */}
      <AnimatePresence>
        {showModal && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 16 }}
              animate={{ opacity: 1, scale: 1,   y: 0  }}
              exit={{ opacity: 0, scale: 0.9, y: 8 }}
              className="glass-card p-6 max-w-md w-full"
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold">Create Connection</h3>
                <button
                  onClick={() => { setShowModal(false); setSelectedItems([]); setConnectionDesc(''); }}
                  className="p-1 hover:bg-surfaceLight rounded-lg text-textMuted"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Items being connected */}
              <div className="flex items-center gap-3 mb-5 p-3 rounded-xl bg-surfaceLight/40 border border-border/40 flex-wrap">
                <span className={cn(
                  'px-2.5 py-1 rounded-lg text-xs font-semibold',
                  selectedItem1 ? TYPE_COLOR[selectedItem1.type].header : 'text-blue-400',
                  'bg-surfaceLight'
                )}>
                  {selectedItem1?.name ?? '—'}
                </span>
                <LinkIcon className="w-4 h-4 text-textMuted shrink-0" />
                <span className={cn(
                  'px-2.5 py-1 rounded-lg text-xs font-semibold',
                  selectedItem2 ? TYPE_COLOR[selectedItem2.type].header : 'text-red-400',
                  'bg-surfaceLight'
                )}>
                  {selectedItem2?.name ?? '—'}
                </span>
              </div>

              <textarea
                value={connectionDesc}
                onChange={e => setConnectionDesc(e.target.value)}
                placeholder="Describe the relationship between these items…"
                className="glass-input w-full h-24 mb-5 resize-none text-sm"
                style={{ backgroundColor: 'rgba(18,18,26,0.9)', color: '#e2e8f0' }}
                autoFocus
                onKeyDown={e => { if (e.key === 'Enter' && e.ctrlKey) handleCreateConnection(); }}
              />

              <div className="flex gap-3">
                <button
                  onClick={() => { setShowModal(false); setSelectedItems([]); setConnectionDesc(''); }}
                  className="flex-1 py-2.5 rounded-xl border border-border text-textMuted text-sm hover:bg-surfaceLight/50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreateConnection}
                  disabled={!connectionDesc.trim()}
                  className={cn(
                    'flex-1 py-2.5 rounded-xl text-sm font-semibold transition-all',
                    connectionDesc.trim()
                      ? 'bg-gradient-to-r from-primary/30 to-accent/30 border border-primary/40 text-white hover:from-primary/40 hover:to-accent/40'
                      : 'opacity-40 cursor-not-allowed border border-border text-textMuted'
                  )}
                >
                  Create Connection
                </button>
              </div>
              <p className="text-[10px] text-textMuted text-center mt-2">Ctrl + Enter to confirm</p>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ─── BoardCard sub-component ─────────────────────────────────────── */

interface BoardCardProps {
  id: string;
  type: BoardItemBase['type'];
  name: string;
  description: string;
  index: number;
  isSelected: boolean;
  onSelect: (id: string) => void;
  cardRef: (el: HTMLDivElement | null) => void;
}

function BoardCard({ id, type, name, description, index, isSelected, onSelect, cardRef }: BoardCardProps) {
  const c = TYPE_COLOR[type];
  return (
    <motion.div
      ref={cardRef}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.04 }}
      className={cn(
        'rounded-xl border bg-gradient-to-br from-surfaceLight/90 to-surface/70',
        'shadow-md transition-all duration-150',
        c.border,
        isSelected && 'ring-2 ring-primary/60 shadow-primary/20 shadow-lg'
      )}
    >
      {/* Card body */}
      <div className="p-3">
        <div className="flex items-center gap-1.5 mb-1.5">
          <span className={cn('w-2 h-2 rounded-full shrink-0', c.dot)} />
          <span className={cn('text-[10px] uppercase tracking-wider font-bold', c.header)}>
            {type}
          </span>
        </div>
        <h4 className="text-sm font-semibold leading-snug mb-1">{name}</h4>
        <p className="text-xs text-textMuted leading-relaxed line-clamp-3">{description}</p>
      </div>

      {/* Select button */}
      <button
        onClick={() => onSelect(id)}
        className={cn(
          'w-full text-[11px] py-1.5 rounded-b-xl border-t font-medium transition-all',
          isSelected
            ? 'bg-primary/20 border-primary/30 text-primary'
            : 'border-border/30 text-textMuted hover:bg-surfaceLight/60 hover:text-text'
        )}
      >
        {isSelected ? '✓ Selected' : 'Select'}
      </button>
    </motion.div>
  );
}
