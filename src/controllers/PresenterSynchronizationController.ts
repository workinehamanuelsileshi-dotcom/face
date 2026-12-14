import { useCallback, useEffect, useState } from 'react';
import { PresentationPayload } from '../types';

interface UsePresenterSyncOptions {
  activePresentation: PresentationPayload | null;
  isSpeaking: boolean;
  onFocusCard: (cardId: string | null) => void;
  onFocusAnchor: (anchorId: string | null) => void;
}

/**
 * Synchronizes active spoken sentence indices with Explainer cards,
 * process diagram steps, and subtle robot focus direction, then returns gaze
 * cleanly to the user when speaking completes.
 */
export function usePresenterSynchronizationController({
  activePresentation,
  isSpeaking,
  onFocusCard,
  onFocusAnchor,
}: UsePresenterSyncOptions) {
  const [activeSentenceIndex, setActiveSentenceIndex] = useState<number>(0);
  const [activeProcessStepIndex, setActiveProcessStepIndex] = useState<number>(0);

  useEffect(() => {
    setActiveSentenceIndex(0);
    setActiveProcessStepIndex(0);
  }, [activePresentation?.id]);

  const syncWithSpokenSentence = useCallback(
    (sentenceIndex: number) => {
      setActiveSentenceIndex(sentenceIndex);
      if (!activePresentation) return;

      const sentenceParts = (activePresentation.summary || '')
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const totalSentences = Math.max(
        sentenceParts.length,
        activePresentation.cards?.length || 1,
        1
      );
      const progress =
        totalSentences > 1
          ? Math.min(1, Math.max(0, sentenceIndex / (totalSentences - 1)))
          : 0;

      const cards = activePresentation.cards || [];
      if (cards.length > 0) {
        const directMatch = cards.find((c) => c.speechSectionIndex === sentenceIndex);
        const proportionalIdx = Math.min(
          cards.length - 1,
          Math.floor(progress * cards.length)
        );
        const matched = directMatch || cards[proportionalIdx];
        if (matched) {
          onFocusCard(matched.id);
          onFocusAnchor(matched.id);
        }
      }

      if (activePresentation.diagram && activePresentation.diagram.length > 0) {
        const stageCount = activePresentation.diagram.length;
        const stageIdx = Math.min(
          stageCount - 1,
          Math.floor(progress * stageCount)
        );
        setActiveProcessStepIndex(stageIdx);
      }
    },
    [activePresentation, onFocusAnchor, onFocusCard]
  );

  // Return robot focus cleanly toward center when speech ends in companion/followup
  useEffect(() => {
    if (!isSpeaking && activePresentation?.layoutType === 'explainer') {
      const stageCount = activePresentation.diagram?.length || 0;
      if (stageCount > 0 && activeSentenceIndex >= stageCount) {
        setActiveProcessStepIndex(stageCount - 1);
      }
    }
  }, [activePresentation, activeSentenceIndex, isSpeaking]);

  return {
    activeSentenceIndex,
    activeProcessStepIndex,
    setActiveProcessStepIndex,
    syncWithSpokenSentence,
  };
}
