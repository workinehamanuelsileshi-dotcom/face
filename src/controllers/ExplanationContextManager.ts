import { useCallback, useRef, useState } from 'react';
import { AttachmentPayload } from '../types';
import { ExplanationEngine } from '../engines/ExplanationEngine';

export interface ExplanationSpeechProgress {
  sentences: string[];
  currentIndex: number;
  pausedAtIndex: number | null;
  hasRemaining: boolean;
}

export function useExplanationContextManager() {
  const [explainerModeEnabled, setExplainerModeEnabled] = useState(false);
  const explainerModeRef = useRef(false);
  explainerModeRef.current = explainerModeEnabled;

  const [pendingAttachment, setPendingAttachment] =
    useState<AttachmentPayload | null>(null);
  const [activeTopic, setActiveTopic] = useState<string>('');
  const [speechProgress, setSpeechProgress] = useState<ExplanationSpeechProgress>({
    sentences: [],
    currentIndex: 0,
    pausedAtIndex: null,
    hasRemaining: false,
  });

  const sentencesRef = useRef<string[]>([]);
  const currentSentenceIdxRef = useRef<number>(0);

  const toggleExplainerMode = useCallback(() => {
    setExplainerModeEnabled((prev) => {
      const next = !prev;
      explainerModeRef.current = next;
      return next;
    });
  }, []);

  const setExplainerActive = useCallback((active: boolean) => {
    explainerModeRef.current = active;
    setExplainerModeEnabled(active);
  }, []);

  const recordSpokenResponse = useCallback((fullText: string) => {
    const sentences = ExplanationEngine.splitIntoSpokenSentences(fullText);
    sentencesRef.current = sentences;
    currentSentenceIdxRef.current = 0;
    setSpeechProgress({
      sentences,
      currentIndex: 0,
      pausedAtIndex: null,
      hasRemaining: sentences.length > 0,
    });
  }, []);

  const markSentenceStarted = useCallback((index: number) => {
    currentSentenceIdxRef.current = index;
    setSpeechProgress((prev) => ({
      ...prev,
      currentIndex: index,
      hasRemaining: index + 1 < prev.sentences.length,
    }));
  }, []);

  const pauseAndBookmarkSpeech = useCallback(() => {
    const sentences = sentencesRef.current;
    const resumeIdx = Math.min(
      currentSentenceIdxRef.current,
      Math.max(0, sentences.length - 1)
    );
    setSpeechProgress((prev) => ({
      ...prev,
      pausedAtIndex: resumeIdx,
      hasRemaining: sentences.length > 0 && resumeIdx < sentences.length,
    }));
    return sentences.slice(resumeIdx);
  }, []);

  const getRemainingSentencesForResume = useCallback((): {
    sentences: string[];
    startIndex: number;
  } => {
    const sentences = sentencesRef.current;
    if (sentences.length === 0) return { sentences: [], startIndex: 0 };
    const startIdx = Math.min(
      speechProgress.pausedAtIndex ?? currentSentenceIdxRef.current,
      sentences.length - 1
    );
    return {
      sentences: sentences.slice(startIdx),
      startIndex: startIdx,
    };
  }, [speechProgress.pausedAtIndex]);

  const clearSpeechBookmark = useCallback(() => {
    setSpeechProgress((prev) => ({
      ...prev,
      pausedAtIndex: null,
    }));
  }, []);

  const resetContext = useCallback(() => {
    sentencesRef.current = [];
    currentSentenceIdxRef.current = 0;
    setActiveTopic('');
    setSpeechProgress({
      sentences: [],
      currentIndex: 0,
      pausedAtIndex: null,
      hasRemaining: false,
    });
  }, []);

  return {
    explainerModeEnabled,
    explainerModeRef,
    pendingAttachment,
    activeTopic,
    speechProgress,
    setPendingAttachment,
    setActiveTopic,
    toggleExplainerMode,
    setExplainerActive,
    recordSpokenResponse,
    markSentenceStarted,
    pauseAndBookmarkSpeech,
    getRemainingSentencesForResume,
    clearSpeechBookmark,
    resetContext,
  };
}
