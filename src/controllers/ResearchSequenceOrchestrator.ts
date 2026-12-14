import { useCallback, useEffect, useRef, useState } from 'react';
import {
  PresentationPayload,
  PresentationSource,
  ResearchPhase,
  ResearchProgressSnapshot,
  SpatialPresentationStage,
} from '../types';

const PHASE_LABELS: Record<ResearchPhase, string> = {
  idle: '',
  understanding: 'Understanding request',
  investigation: 'Searching live sources',
  analysis: 'Analyzing findings',
  presentation: 'Presenting brief',
  followup: 'Ready for follow-up',
};

function stageForPhase(phase: ResearchPhase): SpatialPresentationStage {
  if (phase === 'understanding' || phase === 'investigation') return 'scene_intro';
  if (phase === 'analysis') return 'object_intro';
  if (phase === 'presentation') return 'guided_explanation';
  if (phase === 'followup') return 'focused_exploration';
  return 'idle';
}

/**
 * Coordinates the genuine stages of a research & spatial presentation turn:
 * 1. understanding (scene_intro)
 * 2. investigation (scene_intro -> object_intro)
 * 3. analysis (object_intro)
 * 4. presentation (guided_explanation / relationship_demo)
 * 5. followup (focused_exploration / conclusion)
 */
export function useResearchSequenceOrchestrator() {
  const [snapshot, setSnapshot] = useState<ResearchProgressSnapshot>({
    phase: 'idle',
    presentationStage: 'idle',
    stepLabel: '',
    discoveredSources: [],
    groundingMode: 'live-search',
    activeAnchorId: null,
    phaseStartedAt: Date.now(),
    connectionPairs: [],
  });

  const phaseRef = useRef<ResearchPhase>('idle');
  const analysisTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = useCallback(() => {
    if (analysisTimerRef.current) {
      clearTimeout(analysisTimerRef.current);
      analysisTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  const setPhase = useCallback((phase: ResearchPhase, customLabel?: string) => {
    phaseRef.current = phase;
    setSnapshot((prev) => ({
      ...prev,
      phase,
      presentationStage: stageForPhase(phase),
      stepLabel: customLabel ?? PHASE_LABELS[phase],
      phaseStartedAt: Date.now(),
    }));
  }, []);

  const setPresentationStage = useCallback((presentationStage: SpatialPresentationStage) => {
    setSnapshot((prev) => ({
      ...prev,
      presentationStage,
    }));
  }, []);

  const beginTurn = useCallback(
    (isResearchTurn: boolean) => {
      clearTimers();
      if (!isResearchTurn) {
        return;
      }
      phaseRef.current = 'understanding';
      setSnapshot({
        phase: 'understanding',
        presentationStage: 'scene_intro',
        stepLabel: PHASE_LABELS.understanding,
        discoveredSources: [],
        groundingMode: 'live-search',
        activeAnchorId: null,
        phaseStartedAt: Date.now(),
        connectionPairs: [],
      });

      analysisTimerRef.current = setTimeout(() => {
        if (phaseRef.current === 'understanding') {
          setPhase('investigation');
        }
      }, 360);
    },
    [clearTimers, setPhase]
  );

  const handleStreamStatus = useCallback(
    (streamPhase: string, message?: string) => {
      if (phaseRef.current === 'idle') return;
      if (streamPhase === 'searching') {
        clearTimers();
        setPhase('investigation', message || PHASE_LABELS.investigation);
      } else if (streamPhase === 'composing' || streamPhase === 'analyzing') {
        clearTimers();
        setPhase('analysis', message || PHASE_LABELS.analysis);
      }
    },
    [clearTimers, setPhase]
  );

  const handleSourcesDiscovered = useCallback(
    (sources: PresentationSource[], groundingMode: string) => {
      clearTimers();
      phaseRef.current = sources.length > 0 ? 'analysis' : 'investigation';
      const pairs: Array<[string, string]> = [];
      for (let i = 0; i < Math.min(sources.length - 1, 4); i++) {
        pairs.push([`src_${i}`, `src_${i + 1}`]);
      }

      setSnapshot((prev) => ({
        ...prev,
        phase: phaseRef.current,
        presentationStage: stageForPhase(phaseRef.current),
        stepLabel:
          sources.length > 0
            ? `Analyzing ${sources.length} ${sources.length === 1 ? 'source' : 'sources'}`
            : PHASE_LABELS.investigation,
        discoveredSources: sources,
        groundingMode,
        activeAnchorId: sources.length > 0 ? 'src_0' : prev.activeAnchorId,
        phaseStartedAt: Date.now(),
        connectionPairs: pairs,
      }));
    },
    [clearTimers]
  );

  const handlePresentationReady = useCallback(
    (presentation: PresentationPayload, focusCardId?: string | null) => {
      clearTimers();
      const pairs: Array<[string, string]> = [];
      const seen = new Set<string>();
      const pushPair = (a: string, b: string) => {
        if (!a || !b || a === b) return;
        const key = [a, b].sort().join('::');
        if (!seen.has(key) && pairs.length < 4) {
          seen.add(key);
          pairs.push([a, b]);
        }
      };

      presentation.cards.forEach((c) => {
        c.connectsToCardIds?.forEach((targetId) => pushPair(c.id, targetId));
      });

      const cardIds = presentation.cards.map((c) => c.id);
      if (cardIds.length >= 2) {
        pushPair(cardIds[0], cardIds[1]);
      }
      if (presentation.chart?.data[0] && cardIds[0]) {
        pushPair(cardIds[0], presentation.chart.data[0].id);
      }
      if (presentation.comparison && cardIds[0]) {
        pushPair(cardIds[0], presentation.comparison.id);
      }
      if (cardIds.length >= 3) {
        pushPair(cardIds[1], cardIds[2]);
      }
      if (cardIds.length >= 4) {
        pushPair(cardIds[2], cardIds[3]);
      }

      const initialStage: SpatialPresentationStage =
        presentation.activeView === 'knowledge_graph' ||
        presentation.activeView === 'comparison'
          ? 'relationship_demo'
          : 'guided_explanation';

      phaseRef.current = 'presentation';
      setSnapshot((prev) => ({
        ...prev,
        phase: 'presentation',
        presentationStage: initialStage,
        stepLabel: PHASE_LABELS.presentation,
        discoveredSources:
          presentation.sources.length > 0
            ? presentation.sources
            : prev.discoveredSources,
        groundingMode: presentation.dataStatus.mode,
        activeAnchorId:
          focusCardId || presentation.focusCardId || presentation.cards[0]?.id || null,
        phaseStartedAt: Date.now(),
        connectionPairs: pairs,
      }));
    },
    [clearTimers]
  );

  const markSpeechFinished = useCallback((isIntelligenceMode: boolean) => {
    if (!isIntelligenceMode) {
      phaseRef.current = 'idle';
      setSnapshot((prev) => ({
        ...prev,
        phase: 'idle',
        presentationStage: 'idle',
        stepLabel: '',
        phaseStartedAt: Date.now(),
      }));
      return;
    }

    if (phaseRef.current === 'presentation' || phaseRef.current === 'analysis') {
      phaseRef.current = 'followup';
      setSnapshot((prev) => ({
        ...prev,
        phase: 'followup',
        presentationStage: 'focused_exploration',
        stepLabel: PHASE_LABELS.followup,
        phaseStartedAt: Date.now(),
      }));
    }
  }, []);

  const focusAnchor = useCallback((anchorId: string | null) => {
    setSnapshot((prev) => ({
      ...prev,
      activeAnchorId: anchorId,
      presentationStage: anchorId ? 'focused_exploration' : prev.presentationStage,
    }));
  }, []);

  const resetToIdle = useCallback(() => {
    clearTimers();
    phaseRef.current = 'idle';
    setSnapshot({
      phase: 'idle',
      presentationStage: 'idle',
      stepLabel: '',
      discoveredSources: [],
      groundingMode: 'live-search',
      activeAnchorId: null,
      phaseStartedAt: Date.now(),
      connectionPairs: [],
    });
  }, [clearTimers]);

  return {
    researchState: snapshot,
    beginTurn,
    handleStreamStatus,
    handleSourcesDiscovered,
    handlePresentationReady,
    markSpeechFinished,
    focusAnchor,
    setPresentationStage,
    resetToIdle,
  };
}
