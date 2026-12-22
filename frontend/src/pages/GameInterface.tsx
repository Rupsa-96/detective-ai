import { useEffect, useState, useCallback, useRef } from 'react';
import type { ReactNode } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Search, MessageSquare, FileText, Network, Map,
  Save, Lightbulb, ArrowLeft, Loader2,
  Fingerprint, Camera, FlaskConical, Scroll, Package,
  Dna, Wrench, BookOpen, Shield, Microscope,
  CheckCircle2, Lock,
} from 'lucide-react';
import { AnimatePresence } from 'framer-motion';
import { cn } from '../lib/utils';
import { useGameStore, useCurrentGame, useCurrentCase } from '../lib/store';
import { gameApi, caseApi } from '../lib/api';
import { InterrogationMessage, InvestigationStatus, AccusationResult, ContextualHint } from '../types';
import CrimeBoard from '../components/CrimeBoard';
import AccusationPanel from '../components/AccusationPanel';
import InvestigationHints from '../components/InvestigationHints';
import InterrogationScene from '../components/InterrogationScene';
import CaseResultScreen from '../components/CaseResultScreen';

const PLAY_TIME_INTERVAL_SEC = 15;

export default function GameInterface() {
  const { gameId } = useParams<{ gameId: string }>();
  const navigate = useNavigate();
  const currentGame = useCurrentGame();
  const currentCase = useCurrentCase();
  const setCurrentGame = useGameStore((s) => s.setCurrentGame);
  const setCurrentCase = useGameStore((s) => s.setCurrentCase);
  const setPlayer = useGameStore((s) => s.setPlayer);
  const setError = useGameStore((s) => s.setError);
  const player = useGameStore((s) => s.player);
  const [activeTab, setActiveTab] = useState<'investigation' | 'interrogation' | 'board' | 'evidence' | 'timeline'>('investigation');
  const [selectedNPC, setSelectedNPC] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [approach, setApproach] = useState<'neutral' | 'aggressive' | 'empathetic'>('neutral');
  const [selectedEvidence, setSelectedEvidence] = useState<string | null>(null);
  const [isInterviewing, setIsInterviewing] = useState(false);
  const [accusationResult, setAccusationResult] = useState<AccusationResult | null>(null);
  const [investigationStatus, setInvestigationStatus] = useState<InvestigationStatus | null>(null);
  const [selectedAccusationSuspect, setSelectedAccusationSuspect] = useState<string | null>(null);
  const [isSubmittingAccusation, setIsSubmittingAccusation] = useState(false);
  const [activeHints, setActiveHints] = useState<ContextualHint[]>([]);
  const [isRequestingHint, setIsRequestingHint] = useState(false);
  const [isLoadingGame, setIsLoadingGame] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const loadedGameIdRef = useRef<string | null>(null);
  const playTimeRef = useRef<number>(0);
  // Result screen — shown after a definitive accusation outcome
  const [showResultScreen, setShowResultScreen] = useState(false);
  // Interrogation in-chat notifications
  const [contradictionAlert, setContradictionAlert] = useState<string | null>(null);
  const [clueFoundAlert, setClueFoundAlert] = useState<string | null>(null);
  const prevDiscoveredCluesRef = useRef<string[]>([]);
  const prevExposedLiesRef = useRef<Record<string, string[]>>({});

  const refreshInvestigationStatus = useCallback(async () => {
    if (!gameId) return;
    try {
      const response = await gameApi.getInvestigationStatus(gameId);
      setInvestigationStatus(response.data.data);
    } catch (error) {
      console.error('Failed to load investigation status:', error);
    }
  }, [gameId]);

  const addHint = useCallback((hint: ContextualHint | null | undefined) => {
    if (!hint) return;
    setActiveHints(prev => {
      if (prev.some(h => h.id === hint.id)) return prev;
      return [...prev, hint];
    });
  }, []);

  const loadGameState = useCallback(async (force = false) => {
    if (!gameId) return;

    if (
      !force &&
      loadedGameIdRef.current === gameId &&
      currentGame?.gameId === gameId &&
      currentCase?.id === currentGame.caseId
    ) {
      return;
    }

    setIsLoadingGame(true);
    try {
      const gameResponse = await gameApi.getState(gameId);
      const gameState = gameResponse.data.data;
      setCurrentGame(gameState);
      playTimeRef.current = gameState.playTime;

      if (!currentCase || currentCase.id !== gameState.caseId || force) {
        const caseResponse = await caseApi.get(gameState.caseId);
        setCurrentCase(caseResponse.data.data);
      }

      loadedGameIdRef.current = gameId;
      await refreshInvestigationStatus();
    } catch (error) {
      console.error('Failed to load game state:', error);
      setError('Failed to load game');
    } finally {
      setIsLoadingGame(false);
    }
  }, [gameId, currentGame?.gameId, currentGame?.caseId, currentCase?.id, setCurrentGame, setCurrentCase, setError, refreshInvestigationStatus]);

  useEffect(() => {
    if (gameId) loadGameState();
  }, [gameId]);

  useEffect(() => {
    if (activeTab === 'timeline' && currentGame && (currentGame.timelineProgress ?? 0) < 1) {
      gameApi.markTimelineReviewed(currentGame.gameId).then(res => {
        const data = res.data.data;
        if (data.gameState) setCurrentGame(data.gameState);
        addHint(data.contextualHint);
        refreshInvestigationStatus();
      }).catch(console.error);
    }
  }, [activeTab, currentGame?.gameId]);

  useEffect(() => {
    if (!currentGame || currentGame.phase === 'conclusion') return;

    const tick = () => {
      if (document.visibilityState !== 'visible') return;
      gameApi.incrementPlayTime(currentGame.gameId, PLAY_TIME_INTERVAL_SEC).catch(() => {});
      playTimeRef.current += PLAY_TIME_INTERVAL_SEC;
    };

    const interval = window.setInterval(tick, PLAY_TIME_INTERVAL_SEC * 1000);
    return () => clearInterval(interval);
  }, [currentGame?.gameId, currentGame?.phase]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [currentGame?.interrogationHistory, selectedNPC]);

  const selectedNpcDialogue: InterrogationMessage[] =
    selectedNPC && currentGame?.interrogationHistory
      ? currentGame.interrogationHistory[selectedNPC] || []
      : [];

  const selectedNpcData = selectedNPC && currentCase
    ? [...currentCase.suspects, ...currentCase.witnesses].find(n => n.id === selectedNPC)
    : null;

  const handleInterview = async () => {
    if (!selectedNPC || !question.trim() || !currentGame || isInterviewing) return;

    setIsInterviewing(true);
    const maxRetries = 2;
    let retryCount = 0;
    let success = false;

    while (retryCount <= maxRetries && !success) {
      try {
        const response = await gameApi.interviewNPC(
          currentGame.gameId,
          selectedNPC,
          question,
          approach,
          selectedEvidence || undefined
        );
        const data = response.data.data;
        if (data.gameState) setCurrentGame(data.gameState);
        if (data.player) {
          setPlayer(data.player);
          // Refresh dashboard stats in background
          useGameStore.getState().refreshPlayer(data.player.id, true);
        }
        addHint(data.contextualHint);
        setQuestion('');
        await refreshInvestigationStatus();
        success = true;

        // â”€â”€ Detect newly discovered clues â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        if (data.gameState) {
          const newClues = (data.gameState.discoveredClues as string[]).filter(
            id => !prevDiscoveredCluesRef.current.includes(id)
          );
          if (newClues.length > 0 && currentCase) {
            const clueName = currentCase.clues.find(c => c.id === newClues[0])?.name;
            setClueFoundAlert(clueName ? `New clue discovered: "${clueName}"` : 'New clue discovered!');
            setTimeout(() => setClueFoundAlert(null), 4000);
          }
          prevDiscoveredCluesRef.current = data.gameState.discoveredClues as string[];
        }

        // â”€â”€ Detect contradiction (exposed lie) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        if (selectedNPC && currentCase) {
          const updatedNpc = [...currentCase.suspects, ...currentCase.witnesses]
            .find(n => n.id === selectedNPC);
          const prevExposed = prevExposedLiesRef.current[selectedNPC] ?? [];
          const currentExposed: string[] = (updatedNpc as any)?.exposedLies ?? [];
          const newExposed = currentExposed.filter(l => !prevExposed.includes(l));
          if (newExposed.length > 0) {
            setContradictionAlert(`Contradiction detected! "${selectedNpcData?.name}" has been caught in a lie.`);
            setTimeout(() => setContradictionAlert(null), 5000);
          }
          prevExposedLiesRef.current[selectedNPC] = currentExposed;
        }
      } catch (error: any) {
        console.error(`Failed to interview NPC (attempt ${retryCount + 1}):`, error);
        retryCount++;
        if (retryCount > maxRetries) {
          setError(error.response?.data?.error || 'Failed to get a response. Please try again.');
        } else {
          await new Promise(r => setTimeout(r, 1000));
        }
      }
    }
    setIsInterviewing(false);
  };

  const handleSelectNPC = (npcId: string) => {
    setSelectedNPC(npcId);
    setSelectedEvidence(null);
  };

  const handleDiscoverClue = async (clueId: string) => {
    if (!currentGame) return;
    try {
      const response = await gameApi.discoverClue(currentGame.gameId, clueId);
      const data = response.data.data;
      if (data.gameState) setCurrentGame(data.gameState);
      if (data.player) {
        setPlayer(data.player);
        useGameStore.getState().refreshPlayer(data.player.id, true);
      }
      await refreshInvestigationStatus();
    } catch (error) {
      console.error('Failed to discover clue:', error);
    }
  };

  const handleCollectEvidence = async (evidenceId: string) => {
    if (!currentGame) return;
    try {
      const response = await gameApi.collectEvidence(currentGame.gameId, evidenceId);
      const data = response.data.data;
      if (data.gameState) setCurrentGame(data.gameState);
      if (data.player) {
        setPlayer(data.player);
        useGameStore.getState().refreshPlayer(data.player.id, true);
      }
      addHint(data.contextualHint);
      await refreshInvestigationStatus();
    } catch (error) {
      console.error('Failed to collect evidence:', error);
    }
  };

  const handleGetHint = async () => {
    if (!currentGame || isRequestingHint) return;
    setIsRequestingHint(true);
    try {
      const response = await gameApi.requestHint(currentGame.gameId, 'manual');
      const data = response.data.data;
      if (data.gameState) setCurrentGame(data.gameState);
      addHint(data.hint);
    } catch (error) {
      console.error('Failed to get hint:', error);
    } finally {
      setIsRequestingHint(false);
    }
  };

  const handleSave = async () => {
    if (!currentGame) return;
    try {
      await gameApi.autoSave(currentGame.gameId);
      alert('Investigation saved!');
    } catch (error) {
      console.error('Failed to save game:', error);
    }
  };

  const handleSubmitAccusation = async () => {
    if (!currentGame || !selectedAccusationSuspect || isSubmittingAccusation) return;

    const suspect = currentCase?.suspects.find(s => s.id === selectedAccusationSuspect);
    if (!confirm(`Submit formal accusation against ${suspect?.name}?`)) return;

    setIsSubmittingAccusation(true);
    try {
      const response = await gameApi.makeAccusation(currentGame.gameId, selectedAccusationSuspect);
      const data = response.data.data;

      setAccusationResult({
        correct: data.correct,
        caseClosed: data.caseClosed,
        canRetry: data.canRetry,
        explanation: data.explanation,
        clueBreakdown: data.clueBreakdown || [],
        missedClues: data.missedClues,
        score: data.score,
        ending: data.ending,
        wrongAccusations: data.wrongAccusations,
      });

      if (data.gameState) setCurrentGame(data.gameState);
      if (data.player) {
        setPlayer(data.player);
        useGameStore.getState().refreshPlayer(data.player.id, true);
      }

      if (data.correct || data.caseClosed) {
        setCurrentCase({
          ...currentCase!,
          status: data.correct ? 'solved' : 'failed',
        });
      } else {
        // Wrong accusation but retries remain — clear suspect selection
        setSelectedAccusationSuspect(null);
      }

      // Show result screen for every outcome: victory, case-closed defeat,
      // AND wrong-accusation-with-retry (shows defeat screen with TRY AGAIN)
      setTimeout(() => setShowResultScreen(true), 400);

      await refreshInvestigationStatus();
    } catch (error: any) {
      alert(error.response?.data?.error || 'Cannot submit accusation yet');
    } finally {
      setIsSubmittingAccusation(false);
    }
  };

  const handleAddConnection = async (from: string, to: string, description: string) => {
    if (!currentGame) return;
    try {
      const response = await gameApi.addConnection(currentGame.gameId, {
        from,
        to,
        type: 'evidence',
        description,
      });
      const data = response.data.data;
      if (data.gameState) setCurrentGame(data.gameState);
      addHint(data.contextualHint);
      await refreshInvestigationStatus();
    } catch (error) {
      console.error('Failed to add connection:', error);
    }
  };

  const handleRemoveConnection = async (id: string) => {
    if (!currentGame) return;
    const updated = currentGame.boardConnections.filter(c => c.id !== id);
    try {
      const response = await gameApi.updateState(currentGame.gameId, { boardConnections: updated });
      setCurrentGame(response.data.data);
    } catch (error) {
      console.error('Failed to remove connection:', error);
    }
  };

  if (isLoadingGame || !currentGame || !currentCase) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary mr-3" />
        <span className="text-textMuted">Loading case...</span>
      </div>
    );
  }

  const allNPCs = [...currentCase.suspects, ...currentCase.witnesses];
  const collectedEvidence = currentCase.evidence.filter(e =>
    currentGame.collectedEvidence.includes(e.id)
  );

  const caseClosed =
    currentCase.status === 'solved' ||
    currentCase.status === 'failed' ||
    currentGame.phase === 'conclusion' ||
    (accusationResult?.caseClosed ?? false);

  return (
    <div className="min-h-screen bg-background flex flex-col">

      {/* ── Cinematic result screen overlay ── */}
      {showResultScreen && accusationResult && (
        <CaseResultScreen
          result={accusationResult}
          caseTitle={currentCase.title}
          caseLocation={`${currentCase.location}, ${currentCase.country}`}
          discoveredClues={currentGame.discoveredClues.length}
          totalClues={currentCase.clues.length}
          collectedEvidence={currentGame.collectedEvidence.length}
          playerRank={player?.reputation?.rank ?? 'Rookie'}
          canRetry={accusationResult.canRetry && !accusationResult.correct}
          revealCriminal={!accusationResult.canRetry}
          criminalName={
            !accusationResult.canRetry
              ? currentCase.suspects.find(s => s.id === currentCase.solution?.culpritId)?.name
              : undefined
          }
          onPlayNext={() => { setShowResultScreen(false); navigate('/dashboard'); }}
          onViewReport={() => { setShowResultScreen(false); setActiveTab('evidence'); }}
          onDashboard={() => { setShowResultScreen(false); navigate('/dashboard'); }}
          onTryAgain={() => {
            setShowResultScreen(false);
            setSelectedAccusationSuspect(null);
            setAccusationResult(null);
          }}
          onReviewEvidence={() => { setShowResultScreen(false); setActiveTab('evidence'); }}
        />
      )}
      <header className="glass-card m-4 p-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button onClick={() => navigate('/dashboard')} className="glass-button p-2">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-xl font-bold gradient-text">{currentCase.title}</h1>
            <p className="text-sm text-textMuted">
              {currentCase.location} Â· {currentCase.country}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleGetHint}
            disabled={isRequestingHint || caseClosed}
            className="glass-button flex items-center gap-2 disabled:opacity-50"
          >
            <Lightbulb className="w-5 h-5" />
            {isRequestingHint ? 'Analyzing...' : 'Hint'}
          </button>
          <button onClick={handleSave} className="glass-button flex items-center gap-2">
            <Save className="w-5 h-5" />
            Save
          </button>
        </div>
      </header>

      <div className="mx-4 mb-2 glass-card p-4">
        <div className="flex items-start gap-4">
          <div className="flex-1">
            <h3 className="text-lg font-semibold mb-2">Victim Profile</h3>
            <div className="space-y-1 text-sm">
              <p><span className="font-semibold">{currentCase.victim?.name || currentCase.victimName}</span></p>
              <p className="text-textMuted">{currentCase.victim?.age || 'Unknown'} Years Â· {currentCase.victim?.gender || 'Unknown'}</p>
              <p className="text-textMuted">{currentCase.victim?.occupation || 'Unknown'}</p>
              <p className="text-textMuted">{currentCase.victim?.city || currentCase.location}</p>
              {currentCase.victim?.relationships && currentCase.victim.relationships.length > 0 && (
                <p className="text-textMuted">{currentCase.victim.relationships.join(' Â· ')}</p>
              )}
              <p className="text-textMuted italic mt-2">{currentCase.victim?.background || currentCase.victimDetails}</p>
              {currentCase.victim?.lifestyle && (
                <p className="text-textMuted italic mt-1">{currentCase.victim.lifestyle}</p>
              )}
            </div>
          </div>
        </div>
      </div>

      <InvestigationHints
        hints={activeHints}
        onDismiss={(id) => setActiveHints(prev => prev.filter(h => h.id !== id))}
      />

      {accusationResult && !investigationStatus && (
        <div className="mx-4 mb-2 glass-card p-4 border-l-4 border-primary">
          <p className="text-sm">{accusationResult.explanation}</p>
        </div>
      )}

      <div className="flex-1 flex overflow-hidden p-4 gap-4">
        {/* â”€â”€ Sidebar â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
        <nav className="glass-card flex flex-col w-72 lg:w-80 shrink-0 overflow-hidden">
          {/* Tab navigation â€“ fixed at top */}
          <div className="p-3 space-y-1 border-b border-border/60 shrink-0">
            {[
              { id: 'investigation', icon: Search,       label: 'Investigation' },
              { id: 'interrogation', icon: MessageSquare, label: 'Interrogation' },
              { id: 'board',         icon: Network,       label: 'Crime Board'   },
              { id: 'evidence',      icon: FileText,      label: 'Evidence'      },
              { id: 'timeline',      icon: Map,           label: 'Timeline'      },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={cn(
                  'w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium',
                  'transition-all duration-200 text-left',
                  activeTab === tab.id
                    ? 'bg-primary/20 border border-primary/50 text-primary shadow-sm shadow-primary/10'
                    : 'border border-transparent text-textMuted hover:text-text hover:bg-surfaceLight/50 hover:border-border/50'
                )}
              >
                <tab.icon className={cn(
                  'w-4 h-4 shrink-0',
                  activeTab === tab.id ? 'text-primary' : 'text-textMuted'
                )} />
                <span>{tab.label}</span>
                {activeTab === tab.id && (
                  <div className="ml-auto w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
                )}
              </button>
            ))}
          </div>

          {/* Accusation panel â€“ scrollable */}
          <div className="flex-1 overflow-y-auto custom-scrollbar sidebar-scrollbar px-3 py-3 min-h-0">
            <AccusationPanel
              status={investigationStatus}
              selectedSuspectId={selectedAccusationSuspect}
              onSelectSuspect={setSelectedAccusationSuspect}
              onSubmit={handleSubmitAccusation}
              isSubmitting={isSubmittingAccusation}
              caseClosed={caseClosed}
              result={accusationResult}
            />
          </div>
        </nav>

        <main className="flex-1 glass-card p-6 overflow-auto custom-scrollbar">
          {activeTab === 'investigation' && (
            <div className="space-y-6">
              <h2 className="text-2xl font-bold mb-4">Crime Scene Investigation</h2>
              <p className="text-textMuted mb-6">{currentCase.description}</p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {currentCase.clues.map((clue) => (
                  <motion.div
                    key={clue.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={cn(
                      'glass-card p-4 cursor-pointer transition-all',
                      currentGame.discoveredClues.includes(clue.id) ? 'opacity-50' : 'hover:scale-105'
                    )}
                    onClick={() => !currentGame.discoveredClues.includes(clue.id) && handleDiscoverClue(clue.id)}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className={cn('px-2 py-1 rounded text-xs', getImportanceColor(clue.importance))}>
                        {clue.importance}
                      </span>
                      {currentGame.discoveredClues.includes(clue.id) && (
                        <span className="text-success text-sm">Discovered</span>
                      )}
                    </div>
                    <h3 className="font-semibold mb-2">{clue.name}</h3>
                    <p className="text-sm text-textMuted">{clue.description}</p>
                    <p className="text-xs text-textMuted mt-2">ðŸ“ {clue.location}</p>
                  </motion.div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'interrogation' && (
            <div className="flex flex-col gap-5">
              <h2 className="text-2xl font-bold">Interrogation Room</h2>

              {/* â”€â”€ NPC selection grid â”€â”€ */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {allNPCs.map((npc, idx) => {
                  const isSuspect = 'alibi' in npc;
                  const isSelected = selectedNPC === npc.id;
                  const wasInterviewed = currentGame.interviewedNPCs.includes(npc.id);
                  const msgCount = currentGame.interrogationHistory[npc.id]?.length ?? 0;
                  const hasExposedLies = isSuspect && (npc as any).exposedLies?.length > 0;
                  return (
                    <motion.button
                      key={npc.id}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: idx * 0.04 }}
                      onClick={() => handleSelectNPC(npc.id)}
                      className={cn(
                        'relative rounded-2xl border p-3 text-left transition-all duration-200 overflow-hidden',
                        isSelected
                          ? 'border-primary bg-gradient-to-br from-primary/15 to-accent/10 shadow-lg shadow-primary/20'
                          : 'border-border/60 bg-gradient-to-br from-surfaceLight/70 to-surface/60 hover:border-primary/40'
                      )}
                    >
                      <div className={cn('h-0.5 w-full mb-2',
                        isSuspect
                          ? hasExposedLies ? 'bg-gradient-to-r from-red-500 to-orange-400' : 'bg-gradient-to-r from-red-500/60 to-red-400/40'
                          : 'bg-gradient-to-r from-blue-500/60 to-cyan-400/40'
                      )} />
                      <div className={cn('w-9 h-9 rounded-xl flex items-center justify-center text-base font-bold mb-2',
                        isSuspect ? 'bg-red-500/20 border border-red-500/30 text-red-400' : 'bg-blue-500/20 border border-blue-500/30 text-blue-400'
                      )}>
                        {npc.name.charAt(0)}
                      </div>
                      <p className="text-xs font-semibold leading-tight truncate">{npc.name}</p>
                      <p className="text-[10px] text-textMuted truncate">{npc.occupation}</p>
                      <div className="flex items-center gap-1 mt-1 flex-wrap">
                        <span className={cn('text-[9px] px-1.5 py-0.5 rounded-full border', getEmotionalStateColor(npc.emotionalState?.current))}>
                          {npc.emotionalState?.current ?? 'calm'}
                        </span>
                        {wasInterviewed && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded-full border border-success/30 bg-success/10 text-success">
                            {msgCount}â†©
                          </span>
                        )}
                        {hasExposedLies && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-orange-500/20 border border-orange-500/30 text-orange-400">âš </span>
                        )}
                      </div>
                      {isSelected && <div className="absolute top-2 right-2 w-2 h-2 rounded-full bg-primary animate-pulse" />}
                    </motion.button>
                  );
                })}
              </div>

              {/* â”€â”€ Cinematic interrogation scene â”€â”€ */}
              <AnimatePresence mode="wait">
                {selectedNPC && selectedNpcData ? (
                  <InterrogationScene
                    key={selectedNPC}
                    npc={selectedNpcData}
                    dialogue={selectedNpcDialogue}
                    collectedEvidence={collectedEvidence}
                    isInterviewing={isInterviewing}
                    question={question}
                    approach={approach}
                    selectedEvidence={selectedEvidence}
                    caseClosed={caseClosed}
                    contradictionAlert={contradictionAlert}
                    clueFoundAlert={clueFoundAlert}
                    chatEndRef={chatEndRef}
                    onQuestion={setQuestion}
                    onApproach={setApproach}
                    onEvidence={setSelectedEvidence}
                    onAsk={handleInterview}
                  />
                ) : (
                  <motion.div
                    key="empty"
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                    className="text-center py-16 text-textMuted"
                  >
                    <MessageSquare className="w-12 h-12 mx-auto mb-3 opacity-20" />
                    <p className="text-sm">Select a suspect or witness above to begin interrogation.</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
          {activeTab === 'board' && (
            <CrimeBoard
              clues={currentCase.clues}
              suspects={currentCase.suspects}
              evidence={currentCase.evidence}
              connections={currentGame.boardConnections}
              onAddConnection={handleAddConnection}
              onRemoveConnection={handleRemoveConnection}
            />
          )}

          {activeTab === 'evidence' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-2xl font-bold">Evidence Locker</h2>
                <div className="flex items-center gap-3 text-sm text-textMuted">
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-success" />
                    {currentGame.collectedEvidence.length} collected
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Lock className="w-4 h-4 text-textMuted" />
                    {currentCase.evidence.length - currentGame.collectedEvidence.length} pending
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <AnimatePresence>
                  {currentCase.evidence.map((evidence, idx) => {
                    const isCollected = currentGame.collectedEvidence.includes(evidence.id);
                    return (
                      <motion.div
                        key={evidence.id}
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: idx * 0.04 }}
                        layout
                        className={cn(
                          'relative rounded-2xl border overflow-hidden transition-all duration-300 group',
                          isCollected
                            ? 'border-success/30 bg-gradient-to-br from-surfaceLight/80 to-surface/60'
                            : 'border-border/60 bg-gradient-to-br from-surfaceLight/50 to-surface/40 cursor-pointer hover:border-primary/40 hover:shadow-md hover:shadow-primary/10 hover:-translate-y-0.5'
                        )}
                        onClick={() =>
                          !isCollected && handleCollectEvidence(evidence.id)
                        }
                        whileHover={!isCollected ? { scale: 1.015 } : {}}
                        whileTap={!isCollected ? { scale: 0.98 } : {}}
                      >
                        {/* Collection flash overlay */}
                        {isCollected && (
                          <motion.div
                            className="absolute inset-0 bg-success/10 pointer-events-none rounded-2xl"
                            initial={{ opacity: 0.6 }}
                            animate={{ opacity: 0 }}
                            transition={{ duration: 1.2 }}
                          />
                        )}

                        <div className="p-4">
                          {/* Top row: icon + status badge */}
                          <div className="flex items-start justify-between mb-3">
                            <div className={cn(
                              'w-10 h-10 rounded-xl flex items-center justify-center shrink-0',
                              isCollected
                                ? 'bg-success/15 border border-success/25'
                                : 'bg-primary/15 border border-primary/25'
                            )}>
                              {getEvidenceIcon(evidence.type)}
                            </div>
                            <div className="flex flex-col items-end gap-1">
                              {isCollected ? (
                                <span className="flex items-center gap-1 text-xs font-semibold text-success bg-success/15 border border-success/30 px-2 py-0.5 rounded-full">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Collected
                                </span>
                              ) : (
                                <span className="flex items-center gap-1 text-xs text-textMuted bg-surfaceLight/60 border border-border/50 px-2 py-0.5 rounded-full group-hover:border-primary/40 group-hover:text-primary transition-colors">
                                  <Lock className="w-3 h-3" />
                                  Collect
                                </span>
                              )}
                              <span className={cn(
                                'text-[10px] px-2 py-0.5 rounded-full border font-medium',
                                isCollected
                                  ? 'bg-primary/10 border-primary/20 text-primary/80'
                                  : 'bg-primary/10 border-primary/20 text-primary'
                              )}>
                                {evidence.type}
                              </span>
                            </div>
                          </div>

                          {/* Evidence name */}
                          <h3 className={cn(
                            'font-semibold text-sm mb-1.5 leading-snug',
                            isCollected ? 'text-text/70' : 'text-text'
                          )}>
                            {evidence.name}
                          </h3>

                          {/* Description */}
                          <p className={cn(
                            'text-xs leading-relaxed',
                            isCollected ? 'text-textMuted/70' : 'text-textMuted'
                          )}>
                            {evidence.description}
                          </p>
                        </div>

                        {/* Bottom accent bar */}
                        <div className={cn(
                          'h-0.5 w-full',
                          isCollected
                            ? 'bg-gradient-to-r from-success/40 via-success/60 to-success/40'
                            : 'bg-gradient-to-r from-transparent via-primary/20 to-transparent group-hover:via-primary/40 transition-colors'
                        )} />
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>
            </div>
          )}

          {activeTab === 'timeline' && (
            <div className="space-y-6">
              <h2 className="text-2xl font-bold mb-4">Timeline Reconstruction</h2>
              <div className="space-y-4">
                {currentCase.timeline.map((event, index) => (
                  <motion.div
                    key={event.id}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: index * 0.1 }}
                    className="glass-card p-4 flex gap-4"
                  >
                    <div className="flex flex-col items-center">
                      <div className="w-4 h-4 rounded-full bg-primary" />
                      {index < currentCase.timeline.length - 1 && (
                        <div className="w-0.5 h-full bg-border mt-2" />
                      )}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <span className="font-mono text-sm text-primary">{event.time}</span>
                        {event.verified && (
                          <span className="text-xs text-success">âœ“ Verified</span>
                        )}
                      </div>
                      <p className="mb-2">{event.description}</p>
                      <p className="text-sm text-textMuted">ðŸ“ {event.location}</p>
                      <div className="flex gap-2 mt-2 flex-wrap">
                        {event.participants.map((participant) => (
                          <span key={participant} className="text-xs px-2 py-1 bg-surfaceLight rounded">
                            {participant}
                          </span>
                        ))}
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

function getImportanceColor(importance: string): string {
  switch (importance) {
    case 'critical': return 'bg-red-500/20 text-red-400';
    case 'high': return 'bg-orange-500/20 text-orange-400';
    case 'medium': return 'bg-yellow-500/20 text-yellow-400';
    case 'low': return 'bg-gray-500/20 text-gray-400';
    default: return 'bg-gray-500/20 text-gray-400';
  }
}

function getEmotionalStateColor(state?: string): string {
  switch (state) {
    case 'calm': return 'bg-green-500/20 text-green-400';
    case 'nervous': return 'bg-yellow-500/20 text-yellow-400';
    case 'angry': return 'bg-red-500/20 text-red-400';
    case 'sad': return 'bg-blue-500/20 text-blue-400';
    case 'defensive': return 'bg-orange-500/20 text-orange-400';
    case 'cooperative': return 'bg-emerald-500/20 text-emerald-400';
    case 'hostile': return 'bg-red-600/20 text-red-500';
    default: return 'bg-gray-500/20 text-gray-400';
  }
}

function getEvidenceIcon(type: string): ReactNode {
  const cls = 'w-5 h-5 text-primary';
  const t = (type ?? '').toLowerCase();
  if (t.includes('fingerprint') || t.includes('print'))    return <Fingerprint className={cls} />;
  if (t.includes('photo') || t.includes('camera') || t.includes('image')) return <Camera className={cls} />;
  if (t.includes('chemical') || t.includes('substance') || t.includes('toxin') || t.includes('drug')) return <FlaskConical className={cls} />;
  if (t.includes('document') || t.includes('letter') || t.includes('note') || t.includes('report')) return <Scroll className={cls} />;
  if (t.includes('dna') || t.includes('blood') || t.includes('biological') || t.includes('tissue')) return <Dna className={cls} />;
  if (t.includes('weapon') || t.includes('tool') || t.includes('knife') || t.includes('gun'))  return <Wrench className={cls} />;
  if (t.includes('digital') || t.includes('phone') || t.includes('computer') || t.includes('device')) return <Microscope className={cls} />;
  if (t.includes('book') || t.includes('journal') || t.includes('diary')) return <BookOpen className={cls} />;
  if (t.includes('security') || t.includes('badge') || t.includes('key'))  return <Shield className={cls} />;
  if (t.includes('physical') || t.includes('object') || t.includes('item')) return <Package className={cls} />;
  return <Package className={cls} />;
}
