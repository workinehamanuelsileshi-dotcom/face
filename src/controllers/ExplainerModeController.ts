import { useCallback } from 'react';
import {
  AttachmentPayload,
  ExplainerActionType,
  ExplanationDepth,
  PresentationCard,
  PresentationPayload,
} from '../types';
import { ExplanationEngine } from '../engines/ExplanationEngine';
import { useExplanationDepthController } from './ExplanationDepthController';
import { useExplanationContextManager } from './ExplanationContextManager';

interface UseExplainerModeOptions {
  activePresentation: PresentationPayload | null;
  isSpeaking: boolean;
  voiceOutputEnabled: boolean;
  isPausedForReading: boolean;
  setIsPausedForReading: (paused: boolean) => void;
  beginSpeechStream: (
    onAllEnded?: () => void,
    onSentenceStart?: (index: number, sentence: string) => void
  ) => number;
  enqueueSpeechSentence: (sentence: string, genId: number) => void;
  finishSpeechStream: (genId: number) => void;
  stopSpeaking: (fromInterrupt?: boolean) => void;
  onSentenceStartSync: (index: number) => void;
  submitPrompt: (prompt: string, overrideDepth?: ExplanationDepth) => Promise<void>;
}

export function useExplainerModeController({
  activePresentation,
  isSpeaking,
  voiceOutputEnabled,
  isPausedForReading,
  setIsPausedForReading,
  beginSpeechStream,
  enqueueSpeechSentence,
  finishSpeechStream,
  stopSpeaking,
  onSentenceStartSync,
  submitPrompt,
}: UseExplainerModeOptions) {
  const depthCtrl = useExplanationDepthController('standard');
  const contextMgr = useExplanationContextManager();

  const changeDepth = useCallback(
    (nextDepth: ExplanationDepth) => {
      depthCtrl.setDepth(nextDepth);
      if (activePresentation) {
        const topic = ExplanationEngine.extractTopicFromPayload(activePresentation);
        const prompt = ExplanationEngine.buildDepthPrompt({
          topic,
          targetDepth: nextDepth,
        });
        void submitPrompt(prompt, nextDepth);
      }
    },
    [activePresentation, depthCtrl, submitPrompt]
  );

  const triggerExplainerAction = useCallback(
    (action: ExplainerActionType, card?: PresentationCard | null, stageTitle?: string) => {
      const topic = ExplanationEngine.extractTopicFromPayload(activePresentation);
      const nextDepth: ExplanationDepth =
        action === 'deeper'
          ? 'deep'
          : action === 'simpler'
          ? 'quick'
          : depthCtrl.depthRef.current;
      if (action === 'deeper' || action === 'simpler') {
        depthCtrl.setDepth(nextDepth);
      }
      const prompt = ExplanationEngine.buildActionPrompt({
        action,
        topic,
        card,
        stageTitle,
      });
      void submitPrompt(prompt, nextDepth);
    },
    [activePresentation, depthCtrl, submitPrompt]
  );

  const pauseExplanation = useCallback(() => {
    if (isSpeaking) {
      contextMgr.pauseAndBookmarkSpeech();
      stopSpeaking(true);
      setIsPausedForReading(true);
    }
  }, [contextMgr, isSpeaking, setIsPausedForReading, stopSpeaking]);

  const resumeExplanation = useCallback(() => {
    setIsPausedForReading(false);
    if (!voiceOutputEnabled) return;

    const { sentences, startIndex } = contextMgr.getRemainingSentencesForResume();
    const fallbackSummary =
      sentences.length > 0
        ? sentences
        : activePresentation?.summary
        ? ExplanationEngine.splitIntoSpokenSentences(activePresentation.summary)
        : [];

    if (fallbackSummary.length === 0) return;

    const genId = beginSpeechStream(
      () => {
        contextMgr.clearSpeechBookmark();
      },
      (idx) => {
        const globalIdx = startIndex + idx;
        contextMgr.markSentenceStarted(globalIdx);
        onSentenceStartSync(globalIdx);
      }
    );

    fallbackSummary.forEach((s) => enqueueSpeechSentence(s, genId));
    finishSpeechStream(genId);
  }, [
    activePresentation?.summary,
    beginSpeechStream,
    contextMgr,
    enqueueSpeechSentence,
    finishSpeechStream,
    onSentenceStartSync,
    setIsPausedForReading,
    voiceOutputEnabled,
  ]);

  const togglePauseOrResume = useCallback(() => {
    if (isSpeaking) {
      pauseExplanation();
    } else if (isPausedForReading) {
      resumeExplanation();
    }
  }, [isPausedForReading, isSpeaking, pauseExplanation, resumeExplanation]);

  const attachDocument = useCallback(
    (attachment: AttachmentPayload | null) => {
      contextMgr.setPendingAttachment(attachment);
      if (attachment) {
        contextMgr.setExplainerActive(true);
      }
    },
    [contextMgr]
  );

  return {
    depth: depthCtrl.depth,
    depthRef: depthCtrl.depthRef,
    setDepth: depthCtrl.setDepth,
    changeDepth,
    triggerExplainerAction,
    explainerModeEnabled: contextMgr.explainerModeEnabled,
    explainerModeRef: contextMgr.explainerModeRef,
    toggleExplainerMode: contextMgr.toggleExplainerMode,
    setExplainerActive: contextMgr.setExplainerActive,
    pendingAttachment: contextMgr.pendingAttachment,
    attachDocument,
    recordSpokenResponse: contextMgr.recordSpokenResponse,
    markSentenceStarted: contextMgr.markSentenceStarted,
    pauseExplanation,
    resumeExplanation,
    togglePauseOrResume,
    speechProgress: contextMgr.speechProgress,
    resetContext: contextMgr.resetContext,
  };
}
