import {
  CameraShotPreset,
  CommunicationState,
  PresentationFocusTarget,
  PresentationLayoutType,
  PresentationMode,
  PresentationPayload,
  PresentationViewType,
  ResearchPhase,
} from '../types';

export interface PresentationFocusInput {
  mode: PresentationMode;
  researchPhase: ResearchPhase;
  faceState: CommunicationState;
  isSpeaking: boolean;
  presentation: PresentationPayload | null;
  activeView: PresentationViewType;
  selectedCardId: string | null;
  hasSelectedChartPoint: boolean;
  presenterGazeBias: { x: number; y: number };
  spokenText: string;
}

/**
 * Resolves the single authoritative focus target across 3D holographic panels,
 * 2D presentation cards/charts, camera framing presets, and gesture intent.
 */
export class PresentationFocusController {
  static resolve(input: PresentationFocusInput): PresentationFocusTarget {
    const {
      mode,
      researchPhase,
      faceState,
      isSpeaking,
      presentation,
      activeView,
      selectedCardId,
      hasSelectedChartPoint,
      presenterGazeBias,
      spokenText,
    } = input;

    // Interruption / active voice listening always prioritizes the human speaker
    if (faceState === 'listening') {
      return {
        id: selectedCardId,
        side: 'center',
        kind: 'none',
        cameraPreset: mode === 'intelligence' ? 'user_priority' : 'closeup',
        highlightIndex: -1,
        gestureIntent: 'relaxed',
      };
    }

    // State A: Companion Mode with no active research investigation
    if (mode === 'companion' && (researchPhase === 'idle' || researchPhase === 'followup')) {
      return {
        id: null,
        side: 'center',
        kind: 'none',
        cameraPreset: 'closeup',
        highlightIndex: -1,
        gestureIntent: 'relaxed',
      };
    }

    // Early transition into research mode before full deck mounts
    if (researchPhase === 'understanding') {
      return {
        id: null,
        side: 'right',
        kind: 'source',
        cameraPreset: 'medium_transition',
        highlightIndex: 0,
        gestureIntent: 'summon',
      };
    }

    if (researchPhase === 'investigation') {
      return {
        id: selectedCardId || 'src_0',
        side: 'right',
        kind: 'source',
        cameraPreset: 'wide_presenter',
        highlightIndex: 0,
        gestureIntent: 'examine',
      };
    }

    if (researchPhase === 'analysis' && !presentation) {
      return {
        id: selectedCardId || 'src_1',
        side: 'left',
        kind: 'source',
        cameraPreset: 'wide_presenter',
        highlightIndex: 1,
        gestureIntent: 'connect',
      };
    }

    const layoutType: PresentationLayoutType | null = presentation?.layoutType || null;
    const lower = spokenText.toLowerCase();

    let side: 'left' | 'right' | 'center' =
      presenterGazeBias.x < -1.2 ? 'left' : presenterGazeBias.x > 1.2 ? 'right' : 'center';
    let kind: PresentationFocusTarget['kind'] = 'card';
    let cameraPreset: CameraShotPreset = 'wide_presenter';
    let gestureIntent: PresentationFocusTarget['gestureIntent'] = 'open_present';
    let focusId = selectedCardId;

    if (hasSelectedChartPoint || activeView === 'statistics' || layoutType === 'data') {
      kind = 'chart';
      side = 'right';
      focusId = presentation?.chart?.id || selectedCardId;
      cameraPreset =
        hasSelectedChartPoint || activeView === 'statistics'
          ? 'focus_chart'
          : 'wide_presenter';
      gestureIntent = 'point';
    } else if (activeView === 'comparison' || layoutType === 'comparison') {
      kind = 'comparison';
      if (/\b(first|left|option a|leading)\b/.test(lower)) {
        side = 'left';
        cameraPreset = 'focus_left';
      } else if (/\b(second|right|option b|alternative|versus)\b/.test(lower)) {
        side = 'right';
        cameraPreset = 'focus_right';
      } else {
        side = 'center';
        cameraPreset = 'wide_presenter';
      }
      gestureIntent = 'connect';
    } else if (activeView === 'news' || layoutType === 'news') {
      kind = 'news';
      side = presenterGazeBias.x < -1.2 ? 'left' : 'right';
      cameraPreset = selectedCardId && !isSpeaking ? 'focus_right' : 'wide_presenter';
      gestureIntent = 'open_present';
    } else if (activeView === 'timeline' || activeView === 'diagram') {
      kind = activeView;
      side = 'right';
      cameraPreset = 'focus_right';
      gestureIntent = 'examine';
    } else if (activeView === 'sources') {
      kind = 'source';
      side = 'right';
      cameraPreset = 'focus_right';
      gestureIntent = 'point';
    } else if (selectedCardId) {
      const card = presentation?.cards.find((c) => c.id === selectedCardId);
      const isLeft =
        card?.spatialSlot === 'left' ||
        card?.spatialSlot === 'top-left' ||
        presenterGazeBias.x < -1.2;
      side = isLeft ? 'left' : 'right';
      cameraPreset = !isSpeaking
        ? isLeft
          ? 'focus_left'
          : 'focus_right'
        : 'wide_presenter';
      gestureIntent = isSpeaking ? 'open_present' : 'examine';
    }

    const cards = presentation?.cards || [];
    const idx = focusId ? cards.findIndex((c) => c.id === focusId) : 0;

    return {
      id: focusId,
      side,
      kind,
      cameraPreset,
      highlightIndex: idx >= 0 ? idx : 0,
      gestureIntent,
    };
  }
}
