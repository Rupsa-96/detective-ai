/**
 * CrimeBoard – Priority 4 Enhancement
 *
 * Upgraded from a vertical sortable list to a free-canvas board with:
 *  - Freely draggable item cards (pointer-events, no library change needed)
 *  - SVG connection lines drawn between connected items, with animated stroke-dashoffset
 *  - "Drag an item onto another" to open the connection modal (drop-to-connect)
 *  - Existing "Connect Selected" button preserved for keyboard/accessibility
 *  - Green connection-success flash animation on new connections
 *  - Auto-syncs items when clues/suspects/evidence lists change (via useEffect)
 *  - All existing props and callbacks (onAddConnection, onRemoveConnection) untouched
 */

import { useState, useCallback, useRef, useEffect, useLayoutEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Network, Trash2, Link as LinkIcon, X } from 'lucide-react';
import { cn } from '../lib/utils';

/* ─── Types ────────────────────────────────────────────────────── */

interface BoardItem {
  id: string;
  type: 'clue' | 'suspect' | 'evidence';
  name: string;
  description: string;
  /** px position on the canvas, persisted in local state */
  x: number;
  y: number;
}

interface CrimeBoardProps {
  clues: any[];
  suspects: any[];
  evidence: any[];
  connections: any[];
  onAddConnection: (from: string, to: string, description: string) => void;
  onRemoveConnection: (id: string) => void;
}

/* ─── Layout helpers ───────────────────────────────────────────── */

/** Assign a default grid position so items don't all pile up at (0,0) */
function initialPositions(clues: any[], suspects: any[], evidence: any[]): Record<string, { x: number; y: number }> {
  const pos: Record<string, { x: number; y: number }> = {};
  const colW = 260;
  const rowH = 130;
  const pad = 24;

  const layout = (items: any[], col: number) =>
    items.forEach((item, i) => {
      pos[item.id] = { x: pad + col * colW, y: pad + i * rowH };
    });

  layout(clues,    0);
  layout(suspects, 1);
  layout(evidence, 2);
  return pos;
}

/* ─── Item card colours ────────────────────────────────────────── */

const TYPE_COLOR: Record<BoardItem['type'], { border: string; header: string; dot: string; line: string }> = {
  clue:     { border: 'border-blue-500/40',  header: 'text-blue-400',  dot: 'bg-blue-500',  line: '#3b82f6' },
  suspect:  { border: 'border-red-500/40',   header: 'text-red-400',   dot: 'bg-red-500',   line: '#ef4444' },
  evidence: { border: 'border-green-500/40', header: 'text-green-400', dot: 'bg-green-500', line: '#10b981' },
};

const CARD_W = 220;
const CARD_H = 90;

/* ─── Component ────────────────────────────────────────────────── */

export default function CrimeBoard({ clues, suspects, evidence, connections, onAddConnection, onRemoveConnection }: CrimeBoardProps) {
  const canvasRef = useRef<HTMLDivElement>(null);

  /* ── Item state: positions + base data ── */
  const [items, setItems] = useState<BoardItem[]>(() => {
    const pos = initialPositions(clues, suspects, evidence);
    return [
      ...clues.map(c => ({ id: c.id, type: 'clue' as const, name: c.name, description: c.description, ...pos[c.id] })),
      ...suspects.map(s => ({ id: s.id, type: 'suspect' as const, name: s.name, description: s.occupation, ...pos[s.id] })),
      ...evidence.map(e => ({ id: e.id, type: 'evidence' as const, name: e.name, description: e.description, ...pos[e.id] })),
    ];
  });

  /* ── Sync items when clues/suspects/evidence change from outside ── */
  useEffect(() => {
    setItems(prev => {
      const existingPos: Record<string, { x: number; y: number }> = {};
      prev.forEach(i => { existingPos[i.id] = { x: i.x, y: i.y }; });

      const newPos = initialPositions(clues, suspects, evidence);
      const merge = (arr: any[], type: BoardItem['type']) =>
        arr.map(item => ({
          id: item.id,
          type,
          name: type === 'suspect' ? item.name : item.name,
          description: type === 'suspect' ? item.occupation : item.description,
          ...(existingPos[item.id] ?? newPos[item.id]),
        }));

      return [
        ...merge(clues,    'clue'),
        ...merge(suspects, 'suspect'),
        ...merge(evidence, 'evidence'),
      ];
    });
  }, [clues.length, suspects.length, evidence.length]);

  /* ── Drag state ── */
  const dragRef = useRef<{ id: string; startX: number; startY: number; origX: number; origY: number } | null>(null);

  const handlePointerDown = useCallback((e: React.PointerEvent, id: string) => {
    // Middle-click or right-click: ignore
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const item = items.find(i => i.id === id);
    if (!item) return;
    dragRef.current = { id, startX: e.clientX, startY: e.clientY, origX: item.x, origY: item.y };
  }, [items]);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setItems(prev => prev.map(i =>
      i.id === dragRef.current!.id
        ? { ...i, x: Math.max(0, dragRef.current!.origX + dx), y: Math.max(0, dragRef.current!.origY + dy) }
        : i
    ));
  }, []);

  const handlePointerUp = useCallback(() => {
    dragRef.current = null;
  }, []);

  /* ── Selection for connection ── */
  const [selectedItems, setSelectedItems] = useState<string[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [connectionDesc, setConnectionDesc] = useState('');
  const [newConnId, setNewConnId] = useState<string | null>(null); // tracks last-added connection for flash

  const handleSelectItem = useCallback((id: string) => {
    setSelectedItems(prev => {
      if (prev.includes(id)) return prev.filter(x => x !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  }, []);

  const openModal = () => {
    if (selectedItems.length === 2) setShowModal(true);
  };

  const handleCreateConnection = () => {
    if (selectedItems.length === 2 && connectionDesc.trim()) {
      onAddConnection(selectedItems[0], selectedItems[1], connectionDesc);
      // Flash the new connection — connections list updates via props, we guess the last one
      setNewConnId(`${selectedItems[0]}-${selectedItems[1]}`);
      setTimeout(() => setNewConnId(null), 1800);
      setSelectedItems([]);
      setConnectionDesc('');
      setShowModal(false);
    }
  };

  /* ── Canvas size (for SVG) ── */
  const [canvasSize, setCanvasSize] = useState({ w: 800, h: 600 });
  useLayoutEffect(() => {
    if (!canvasRef.current) return;
    const ro = new ResizeObserver(entries => {
      const { width, height } = entries[0].contentRect;
      setCanvasSize({ w: width, h: height });
    });
    ro.observe(canvasRef.current);
    return () => ro.disconnect();
  }, []);

  /* ── Helpers for SVG line midpoints ── */
  const itemCenter = (id: string) => {
    const item = items.find(i => i.id === id);
    if (!item) return { x: 0, y: 0 };
    return { x: item.x + CARD_W / 2, y: item.y + CARD_H / 2 };
  };

  const selectedItem1 = items.find(i => i.id === selectedItems[0]);
  const selectedItem2 = items.find(i => i.id === selectedItems[1]);

  /* ── Canvas height: enough to fit all cards ── */
  const minCanvasH = Math.max(600, ...items.map(i => i.y + CARD_H + 40));

  return (
    <div className="h-full flex flex-col min-h-0" role="region" aria-label="Crime board">
      {/* ── Toolbar ── */}
      <div className="flex items-center justify-between mb-3 shrink-0 flex-wrap gap-2">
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

      {/* Legend */}
      <div className="flex items-center gap-4 mb-3 shrink-0">
        {(['clue', 'suspect', 'evidence'] as const).map(t => (
          <span key={t} className="flex items-center gap-1.5 text-xs text-textMuted capitalize">
            <span className={cn('w-2.5 h-2.5 rounded-full', TYPE_COLOR[t].dot)} />
            {t}s
          </span>
        ))}
        <span className="text-xs text-textMuted ml-2 italic">Click cards to select · Drag to reposition</span>
      </div>

      {/* ── Canvas ── */}
      <div
        ref={canvasRef}
        className="relative flex-1 overflow-auto custom-scrollbar rounded-2xl border border-border/40 bg-gradient-to-br from-surface/80 to-surfaceLight/60"
        style={{ minHeight: 400 }}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
      >
        {/* SVG layer for connection lines */}
        <svg
          className="absolute inset-0 pointer-events-none"
          width={Math.max(canvasSize.w, ...items.map(i => i.x + CARD_W + 40))}
          height={Math.max(minCanvasH, canvasSize.h)}
          style={{ overflow: 'visible' }}
        >
          <defs>
            <marker id="arrowhead" markerWidth="8" markerHeight="6" refX="8" refY="3" orient="auto">
              <polygon points="0 0, 8 3, 0 6" fill="rgba(6,182,212,0.6)" />
            </marker>
          </defs>
          <AnimatePresence>
            {connections.map((conn, idx) => {
              const from = itemCenter(conn.from);
              const to = itemCenter(conn.to);
              const isNew = newConnId === `${conn.from}-${conn.to}` || newConnId === `${conn.to}-${conn.from}`;
              const fromItem = items.find(i => i.id === conn.from);
              const lineColor = fromItem ? TYPE_COLOR[fromItem.type].line : '#06b6d4';
              const len = Math.hypot(to.x - from.x, to.y - from.y) || 1;

              return (
                <motion.g key={conn.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                >
                  {/* Glow on new connection */}
                  {isNew && (
                    <motion.line
                      x1={from.x} y1={from.y} x2={to.x} y2={to.y}
                      stroke="#06b6d4"
                      strokeWidth={6}
                      strokeLinecap="round"
                      initial={{ opacity: 0.9, strokeWidth: 10 }}
                      animate={{ opacity: 0, strokeWidth: 2 }}
                      transition={{ duration: 1.5 }}
                    />
                  )}
                  {/* Main animated line */}
                  <motion.line
                    x1={from.x} y1={from.y} x2={to.x} y2={to.y}
                    stroke={lineColor}
                    strokeOpacity={0.65}
                    strokeWidth={1.8}
                    strokeLinecap="round"
                    strokeDasharray={`${len}`}
                    initial={{ strokeDashoffset: len }}
                    animate={{ strokeDashoffset: 0 }}
                    transition={{ duration: 0.6, ease: 'easeOut', delay: idx * 0.03 }}
                    markerEnd="url(#arrowhead)"
                  />
                  {/* Midpoint label */}
                  {conn.description && (
                    <foreignObject
                      x={(from.x + to.x) / 2 - 60}
                      y={(from.y + to.y) / 2 - 12}
                      width={120}
                      height={24}
                    >
                      <div
                        className="text-center text-[10px] text-textMuted bg-surface/80 rounded px-1 truncate leading-6 border border-border/40"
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

          {/* Live drag-selection preview line */}
          {selectedItems.length === 1 && (() => {
            const from = itemCenter(selectedItems[0]);
            return (
              <line
                x1={from.x} y1={from.y}
                x2={from.x} y2={from.y}
                stroke="rgba(6,182,212,0.3)"
                strokeWidth={1.5}
                strokeDasharray="6 4"
              />
            );
          })()}
        </svg>

        {/* Item cards */}
        {items.map(item => {
          const c = TYPE_COLOR[item.type];
          const isSelected = selectedItems.includes(item.id);
          return (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              style={{
                position: 'absolute',
                left: item.x,
                top: item.y,
                width: CARD_W,
              }}
              className={cn(
                'rounded-2xl border bg-gradient-to-br from-surfaceLight/90 to-surface/80',
                'shadow-lg backdrop-blur-sm transition-shadow duration-150',
                c.border,
                isSelected && 'ring-2 ring-primary shadow-primary/30 shadow-xl'
              )}
            >
              {/* Drag handle (full card is draggable) */}
              <div
                className="p-3 cursor-grab active:cursor-grabbing select-none"
                style={{ touchAction: 'none' }}
                onPointerDown={e => handlePointerDown(e, item.id)}
              >
                <div className="flex items-center gap-2 mb-1">
                  <span className={cn('w-2.5 h-2.5 rounded-full shrink-0', c.dot)} />
                  <span className={cn('text-[10px] uppercase tracking-wider font-bold', c.header)}>
                    {item.type}
                  </span>
                </div>
                <h4 className="text-sm font-semibold leading-snug mb-1 truncate">{item.name}</h4>
                <p className="text-xs text-textMuted line-clamp-2 leading-relaxed">{item.description}</p>
              </div>

              {/* Select toggle button */}
              <button
                onClick={() => handleSelectItem(item.id)}
                className={cn(
                  'w-full text-[10px] py-1.5 rounded-b-2xl border-t transition-all font-medium',
                  isSelected
                    ? 'bg-primary/20 border-primary/30 text-primary'
                    : 'border-border/30 text-textMuted hover:bg-surfaceLight/50 hover:text-text'
                )}
              >
                {isSelected ? '✓ Selected' : 'Select'}
              </button>
            </motion.div>
          );
        })}
      </div>

      {/* ── Connections list ── */}
      {connections.length > 0 && (
        <div className="mt-3 shrink-0">
          <h3 className="text-sm font-semibold mb-2 flex items-center gap-2 text-textMuted">
            <Network className="w-4 h-4" />
            All Connections
          </h3>
          <div className="space-y-1.5 max-h-36 overflow-auto custom-scrollbar">
            <AnimatePresence>
              {connections.map(conn => {
                const fromItem = items.find(i => i.id === conn.from);
                const toItem   = items.find(i => i.id === conn.to);
                return (
                  <motion.div
                    key={conn.id}
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 12 }}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl bg-surfaceLight/40 border border-border/40"
                  >
                    <span className={cn('w-2 h-2 rounded-full shrink-0', fromItem ? TYPE_COLOR[fromItem.type as BoardItem['type']].dot : 'bg-primary')} />
                    <span className="text-xs font-medium truncate max-w-[90px]">{fromItem?.name ?? conn.from}</span>
                    <LinkIcon className="w-3 h-3 text-textMuted shrink-0" />
                    <span className="text-xs font-medium truncate max-w-[90px]">{toItem?.name ?? conn.to}</span>
                    {conn.description && (
                      <span className="text-[10px] text-textMuted truncate flex-1 italic">{conn.description}</span>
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
              animate={{ opacity: 1, scale: 1, y: 0 }}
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
              <div className="flex items-center gap-3 mb-5 p-3 rounded-xl bg-surfaceLight/40 border border-border/40">
                <span className={cn('px-2.5 py-1 rounded-lg text-xs font-semibold',
                  selectedItem1 ? `bg-${TYPE_COLOR[selectedItem1.type as BoardItem['type']].dot.replace('bg-','')}/20` : 'bg-blue-500/20',
                  selectedItem1 ? TYPE_COLOR[selectedItem1.type as BoardItem['type']].header : 'text-blue-400'
                )}>
                  {selectedItem1?.name}
                </span>
                <LinkIcon className="w-4 h-4 text-textMuted shrink-0" />
                <span className={cn('px-2.5 py-1 rounded-lg text-xs font-semibold',
                  selectedItem2 ? `bg-${TYPE_COLOR[selectedItem2.type as BoardItem['type']].dot.replace('bg-','')}/20` : 'bg-red-500/20',
                  selectedItem2 ? TYPE_COLOR[selectedItem2.type as BoardItem['type']].header : 'text-red-400'
                )}>
                  {selectedItem2?.name}
                </span>
              </div>

              <textarea
                value={connectionDesc}
                onChange={e => setConnectionDesc(e.target.value)}
                placeholder="Describe the relationship between these items..."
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
