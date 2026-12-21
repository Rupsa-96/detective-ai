import { cn } from '../lib/utils';
import { InvestigationStatus, AccusationResult } from '../types';
import {
  Gavel, CheckCircle, XCircle, AlertTriangle,
  Search, MessageSquare, Clock, Link as LinkIcon,
  TrendingUp,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import type { ReactNode } from 'react';

interface AccusationPanelProps {
  status: InvestigationStatus | null;
  selectedSuspectId: string | null;
  onSelectSuspect: (id: string) => void;
  onSubmit: () => void;
  isSubmitting: boolean;
  caseClosed: boolean;
  result: AccusationResult | null;
}

// Requirement icons mapped to backend label text
const reqIcons: Record<string, ReactNode> = {
  'Key Evidence':     <Search className="w-3.5 h-3.5" />,
  'Interrogations':   <MessageSquare className="w-3.5 h-3.5" />,
  'Timeline Review':  <Clock className="w-3.5 h-3.5" />,
  'Connections':      <LinkIcon className="w-3.5 h-3.5" />,
};

function getReqIcon(label: string): ReactNode {
  for (const [key, icon] of Object.entries(reqIcons)) {
    if (label.toLowerCase().includes(key.toLowerCase())) return icon;
  }
  return <TrendingUp className="w-3.5 h-3.5" />;
}

export default function AccusationPanel({
  status,
  selectedSuspectId,
  onSelectSuspect,
  onSubmit,
  isSubmitting,
  caseClosed,
  result,
}: AccusationPanelProps) {
  if (!status) return null;

  const canSubmit = status.readyToAccuse && selectedSuspectId && !caseClosed && !isSubmitting;

  const requirements = Object.values(status.requirements);
  const metCount = requirements.filter(r => r.met).length;
  const progressPercentage = Math.round(
    requirements.reduce((acc, req) => acc + Math.min((req.current / req.required) * 100, 100), 0) /
      requirements.length
  );

  return (
    <div className="mt-auto flex flex-col gap-0 border-t border-border/60 pt-3">

      {/* ── Investigation Progress ─────────────────── */}
      <div className="mb-3">
        {/* Header row */}
        <div className="flex items-center justify-between mb-2 px-1">
          <span className="text-xs font-bold uppercase tracking-widest text-textMuted">
            Progress
          </span>
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-textMuted">{metCount}/{requirements.length}</span>
            <span
              className={cn(
                'text-sm font-bold tabular-nums',
                progressPercentage >= 100 ? 'text-success' :
                progressPercentage >= 60  ? 'text-primary' :
                                            'text-warning'
              )}
            >
              {progressPercentage}%
            </span>
          </div>
        </div>

        {/* Master progress bar */}
        <div className="w-full bg-border rounded-full h-2 mb-3 overflow-hidden">
          <motion.div
            className={cn(
              'h-2 rounded-full transition-all',
              progressPercentage >= 100
                ? 'bg-gradient-to-r from-success to-emerald-400'
                : progressPercentage >= 60
                  ? 'bg-gradient-to-r from-primary to-accent'
                  : 'bg-gradient-to-r from-warning to-orange-400'
            )}
            initial={{ width: 0 }}
            animate={{ width: `${progressPercentage}%` }}
            transition={{ duration: 0.6, ease: 'easeOut' }}
          />
        </div>

        {/* Requirement rows */}
        <div className="space-y-2 rounded-xl bg-surfaceLight/40 border border-border/50 p-2.5">
          {requirements.map((req) => (
            <div key={req.label} className="space-y-1">
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={cn(
                      'shrink-0',
                      req.met ? 'text-success' : 'text-textMuted'
                    )}
                  >
                    {getReqIcon(req.label)}
                  </span>
                  <span
                    className={cn(
                      'text-xs truncate',
                      req.met ? 'text-success font-medium' : 'text-textMuted'
                    )}
                  >
                    {req.label}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="text-xs text-textMuted tabular-nums">
                    {req.current}/{req.required}
                  </span>
                  {req.met && (
                    <CheckCircle className="w-3 h-3 text-success" />
                  )}
                </div>
              </div>
              <div className="w-full bg-border/60 rounded-full h-1 overflow-hidden">
                <motion.div
                  className={cn(
                    'h-1 rounded-full',
                    req.met ? 'bg-success' : 'bg-primary/50'
                  )}
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.min((req.current / req.required) * 100, 100)}%` }}
                  transition={{ duration: 0.5, ease: 'easeOut' }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Accusation Header ─────────────────────── */}
      <div className="flex items-center justify-between mb-2 px-1">
        <p className="text-xs font-bold uppercase tracking-widest text-textMuted">
          Accusation
        </p>
        {!caseClosed && (
          <span
            className={cn(
              'text-xs px-1.5 py-0.5 rounded-full border tabular-nums',
              status.wrongAccusationsRemaining <= 1
                ? 'border-danger/50 bg-danger/10 text-danger'
                : 'border-border text-textMuted'
            )}
          >
            {status.wrongAccusationsRemaining} left
          </span>
        )}
      </div>

      {/* ── Suspect Selection ─────────────────────── */}
      <div className="space-y-1.5">
        <AnimatePresence>
          {status.suspects.map((suspect, i) => (
            <motion.button
              key={suspect.id}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.05 }}
              onClick={() => !caseClosed && onSelectSuspect(suspect.id)}
              disabled={caseClosed}
              className={cn(
                'w-full text-left rounded-xl border transition-all duration-200',
                'p-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                selectedSuspectId === suspect.id
                  ? 'border-primary bg-primary/15 shadow-sm shadow-primary/20'
                  : 'border-border/60 bg-surfaceLight/20 hover:border-primary/40 hover:bg-surfaceLight/40',
                caseClosed && 'opacity-60 cursor-not-allowed'
              )}
            >
              <div className="flex items-start gap-2">
                {/* Radio indicator */}
                <div className="mt-0.5 shrink-0">
                  <div
                    className={cn(
                      'w-4 h-4 rounded-full border-2 flex items-center justify-center transition-colors',
                      selectedSuspectId === suspect.id
                        ? 'border-primary bg-primary'
                        : 'border-border'
                    )}
                  >
                    {selectedSuspectId === suspect.id && (
                      <div className="w-1.5 h-1.5 rounded-full bg-white" />
                    )}
                  </div>
                </div>

                {/* Suspect info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1 mb-0.5">
                    <span className="text-xs font-semibold truncate">{suspect.name}</span>
                    <span
                      className={cn(
                        'text-[10px] px-1.5 py-0.5 rounded-full shrink-0 font-medium tabular-nums',
                        suspect.suspicionLevel >= 70
                          ? 'bg-red-500/20 text-red-400'
                          : suspect.suspicionLevel >= 40
                            ? 'bg-yellow-500/20 text-yellow-400'
                            : 'bg-green-500/20 text-green-400'
                      )}
                    >
                      {suspect.suspicionLevel}%
                    </span>
                  </div>
                  <p className="text-[11px] text-textMuted truncate leading-tight">
                    {suspect.occupation}
                  </p>
                  <p
                    className={cn(
                      'text-[10px] mt-0.5 capitalize',
                      suspect.status === 'Lie Exposed' ? 'text-red-400' :
                      suspect.status === 'Uninvestigated' ? 'text-textMuted' :
                      'text-primary'
                    )}
                  >
                    {suspect.status}
                  </p>
                </div>
              </div>
            </motion.button>
          ))}
        </AnimatePresence>
      </div>

      {/* ── Submit Button ─────────────────────────── */}
      {!caseClosed && (
        <button
          onClick={onSubmit}
          disabled={!canSubmit}
          className={cn(
            'mt-3 w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl',
            'text-sm font-semibold transition-all duration-300',
            canSubmit
              ? 'bg-gradient-to-r from-primary/30 to-accent/30 border border-primary/40 text-white hover:from-primary/40 hover:to-accent/40 hover:border-primary/60 hover:shadow-md hover:shadow-primary/20'
              : 'bg-surfaceLight/30 border border-border/40 text-textMuted cursor-not-allowed opacity-60'
          )}
        >
          <Gavel className="w-4 h-4" />
          {isSubmitting ? 'Submitting…' : 'Submit Accusation'}
        </button>
      )}

      {/* ── Accusation Result Card ────────────────── */}
      {result && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className={cn(
            'mt-3 p-3.5 rounded-xl border text-xs space-y-2',
            result.correct
              ? 'border-success/40 bg-success/10'
              : result.canRetry
                ? 'border-warning/40 bg-warning/10'
                : 'border-danger/40 bg-danger/10'
          )}
        >
          <p className="font-bold flex items-center gap-2 text-sm">
            {result.correct ? (
              <><CheckCircle className="w-4 h-4 text-success shrink-0" /> Case Closed</>
            ) : result.canRetry ? (
              <><AlertTriangle className="w-4 h-4 text-warning shrink-0" /> Wrong Suspect</>
            ) : (
              <><XCircle className="w-4 h-4 text-danger shrink-0" /> Case Failed</>
            )}
          </p>
          <p className="text-xs leading-relaxed text-text/90">{result.explanation}</p>
          {result.correct && result.clueBreakdown.length > 0 && (
            <div>
              <p className="font-semibold mb-1 text-xs">Evidence Chain:</p>
              <ul className="list-disc pl-4 space-y-1 text-textMuted">
                {result.clueBreakdown.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>
          )}
          {!result.correct && result.missedClues && result.missedClues.length > 0 && (
            <div>
              <p className="font-semibold mb-1 text-xs">Contradicting Evidence:</p>
              <ul className="list-disc pl-4 space-y-1 text-textMuted">
                {result.missedClues.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>
          )}
          {result.correct && result.ending && (
            <p className="text-textMuted italic border-t border-border pt-2 mt-2">
              {result.ending}
            </p>
          )}
          {result.correct && (
            <div className="flex items-center gap-2 pt-1 border-t border-border">
              <p className="text-success font-semibold text-xs">+{result.score} XP earned</p>
            </div>
          )}
        </motion.div>
      )}
    </div>
  );
}
