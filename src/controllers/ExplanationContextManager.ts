import { useCallback, useRef, useState } from 'react';
import { AttachmentPayload } from '../types';
import { ExplanationEngine } from '../engines/ExplanationEngine';

export interface ExplanationSpeechProgress {
  sentences: string[];
  currentIndex: number;
  pausedAtIndex: number | null;
  hasRemaining: boolean;
}

export interface ResumableExplanationSnapshot {
  topic: string;
  sentences: string[];
  resumeIndex: number;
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
  const pausedAtIndexRef = useRef<number | null>(null);
  const interruptedExplanationRef = useRef<ResumableExplanationSnapshot | null>(null);
  const activeTopicRef = useRef<string>('');
  activeTopicRef.current = activeTopic;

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

  /**
   * Begins tracking a new explanation response cleanly from index 0.
   */
  const recordSpokenResponse = useCallback((fullText: string, topicHint?: string) => {
    const sentences = ExplanationEngine.splitIntoSpokenSentences(fullText);
    sentencesRef.current = sentences;
    currentSentenceIdxRef.current = 0;
    pausedAtIndexRef.current = null;
    if (topicHint) {
      activeTopicRef.current = topicHint;
      setActiveTopic(topicHint);
    }
    setSpeechProgress({
      sentences,
      currentIndex: 0,
      pausedAtIndex: null,
      hasRemaining: sentences.length > 0,
    });
  }, []);

  /**
   * Synchronizes the final full sentence list after streaming completes without
   * overwriting the currently playing sentence index (so resume bookmarks stay accurate!).
   */
  const syncStreamedResponse = useCallback(
    (fullText: string, options?: { isMainExplanation?: boolean; topicHint?: string }) => {
      const sentences = ExplanationEngine.splitIntoSpokenSentences(fullText);
      const safeIdx = Math.min(
        currentSentenceIdxRef.current,
        Math.max(0, sentences.length - 1)
      );
      sentencesRef.current = sentences;
      currentSentenceIdxRef.current = safeIdx;
      if (options?.topicHint) {
        activeTopicRef.current = options.topicHint;
        setActiveTopic(options.topicHint);
      }
      if (options?.isMainExplanation && sentences.length > 1) {
        interruptedExplanationRef.current = {
          topic: options.topicHint || activeTopicRef.current || 'Explanation',
          sentences,
          resumeIndex: safeIdx,
        };
      }
      setSpeechProgress((prev) => ({
        sentences,
        currentIndex: safeIdx,
        pausedAtIndex: prev.pausedAtIndex,
        hasRemaining: safeIdx + 1 < sentences.length,
      }));
    },
    []
  );

  const registerStreamedSentence = useCallback((index: number, sentence: string) => {
    const clean = sentence.trim();
    if (!clean) return;
    const next = [...sentencesRef.current];
    next[index] = clean;
    sentencesRef.current = next;
    setSpeechProgress((prev) => ({
      ...prev,
      sentences: next,
      hasRemaining: currentSentenceIdxRef.current + 1 < next.length,
    }));
  }, []);

  const markSentenceStarted = useCallback((index: number) => {
    currentSentenceIdxRef.current = index;
    if (interruptedExplanationRef.current) {
      interruptedExplanationRef.current.resumeIndex = index;
    }
    setSpeechProgress((prev) => ({
      ...prev,
      currentIndex: index,
      hasRemaining: index + 1 < prev.sentences.length,
    }));
  }, []);

  const pauseAndBookmarkSpeech = useCallback(() => {
    const sentences = sentencesRef.current;
    if (sentences.length === 0) return [];
    const resumeIdx = Math.min(
      currentSentenceIdxRef.current,
      Math.max(0, sentences.length - 1)
    );
    pausedAtIndexRef.current = resumeIdx;
    interruptedExplanationRef.current = {
      topic: activeTopicRef.current || 'Explanation',
      sentences: [...sentences],
      resumeIndex: resumeIdx,
    };
    setSpeechProgress((prev) => ({
      ...prev,
      pausedAtIndex: resumeIdx,
      hasRemaining: sentences.length > 0 && resumeIdx < sentences.length,
    }));
    return sentences.slice(resumeIdx);
  }, []);

  /**
   * Preserves an explanation bookmark if the user interrupts mid-speech (e.g. asks a
   * side question or taps the robot) without erasing it during the follow-up Q&A.
   */
  const preserveInterruptionBookmark = useCallback(() => {
    const sentences = sentencesRef.current;
    if (sentences.length <= 1) return;
    const idx = Math.min(currentSentenceIdxRef.current, sentences.length - 1);
    if (idx < sentences.length) {
      pausedAtIndexRef.current = idx;
      interruptedExplanationRef.current = {
        topic: activeTopicRef.current || 'Explanation',
        sentences: [...sentences],
        resumeIndex: idx,
      };
      setSpeechProgress((prev) => ({
        ...prev,
        pausedAtIndex: idx,
        hasRemaining: idx < sentences.length,
      }));
    }
  }, []);

  const getRemainingSentencesForResume = useCallback((): {
    sentences: string[];
    startIndex: number;
  } => {
    const activeSentences = sentencesRef.current;
    if (activeSentences.length > 0) {
      const startIdx = Math.min(
        pausedAtIndexRef.current ??
          speechProgress.pausedAtIndex ??
          currentSentenceIdxRef.current,
        activeSentences.length - 1
      );
      return {
        sentences: activeSentences.slice(startIdx),
        startIndex: startIdx,
      };
    }

    const snap = interruptedExplanationRef.current;
    if (snap && snap.sentences.length > 0) {
      const startIdx = Math.min(snap.resumeIndex, snap.sentences.length - 1);
      sentencesRef.current = snap.sentences;
      currentSentenceIdxRef.current = startIdx;
      return {
        sentences: snap.sentences.slice(startIdx),
        startIndex: startIdx,
      };
    }

    return { sentences: [], startIndex: 0 };
  }, [speechProgress.pausedAtIndex]);

  const clearSpeechBookmark = useCallback(() => {
    pausedAtIndexRef.current = null;
    interruptedExplanationRef.current = null;
    setSpeechProgress((prev) => ({
      ...prev,
      pausedAtIndex: null,
    }));
  }, []);

  const resetContext = useCallback(() => {
    sentencesRef.current = [];
    currentSentenceIdxRef.current = 0;
    pausedAtIndexRef.current = null;
    interruptedExplanationRef.current = null;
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
    syncStreamedResponse,
    registerStreamedSentence,
    markSentenceStarted,
    pauseAndBookmarkSpeech,
    preserveInterruptionBookmark,
    getRemainingSentencesForResume,
    clearSpeechBookmark,
    resetContext,
  };
}
