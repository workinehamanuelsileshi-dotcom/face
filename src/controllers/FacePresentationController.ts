import { useMemo } from 'react';
import {
  CommunicationState,
  PresentationMode,
  PresentationPayload,
  PresentationViewType,
} from '../types';
import {
  SpatialGazeBias,
  SpatialPresentationEngine,
} from '../engines/SpatialPresentationEngine';

interface UseFacePresentationOptions {
  mode: PresentationMode;
  faceState: CommunicationState;
  activePresentation: PresentationPayload | null;
  activeView: PresentationViewType;
  selectedCardId: string | null;
  isPausedForReading: boolean;
}

export function useFacePresentationController({
  mode,
  faceState,
  activePresentation,
  activeView,
  selectedCardId,
  isPausedForReading,
}: UseFacePresentationOptions) {
  const presenterGazeBias: SpatialGazeBias = useMemo(() => {
    if (mode !== 'intelligence' || !activePresentation) {
      return { x: 0, y: 0 };
    }

    // Direct presenter attention softly toward the referenced card when speaking, understanding, or inspecting
    if (
      faceState === 'speaking' ||
      faceState === 'understanding' ||
      selectedCardId
    ) {
      const laidOut = SpatialPresentationEngine.layoutCards(
        activePresentation.cards
      );
      const focused = laidOut.find((c) => c.id === selectedCardId);
      return SpatialPresentationEngine.getPresenterGazeBias(
        focused?.resolvedSlot || null,
        activeView
      );
    }

    return { x: 0, y: 0 };
  }, [mode, activePresentation, faceState, selectedCardId, activeView]);

  const presenterPosture: 'neutral' | 'presenting' | 'listening' | 'paused' =
    useMemo(() => {
      if (mode !== 'intelligence') return 'neutral';
      if (isPausedForReading) return 'paused';
      if (faceState === 'listening') return 'listening';
      if (faceState === 'speaking') return 'presenting';
      return 'neutral';
    }, [mode, isPausedForReading, faceState]);

  return {
    presenterGazeBias,
    presenterPosture,
  };
}
