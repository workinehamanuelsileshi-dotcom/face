import React, { useEffect, useRef, useState } from 'react';
import {
  CharacterProfileId,
  CommunicationState,
  ExplainerSubjectDomain,
  ExpressionAnimationPreferences,
  ExpressionBlend,
  InteractionPreferences,
  PresentationLayoutType,
  PresentationMode,
  PresentationPayload,
  PresentationSource,
  PresentationViewType,
  RenderQualityMode,
  ResearchPhase,
  SpatialAnchorKind,
  SpatialSceneCommand,
  SpatialSelectionInfo,
  Theme,
} from '../types';
import {
  Projected3DCallout,
  SpatialSceneController,
} from '../controllers/SpatialSceneController';
import { DEFAULT_CHARACTER_PROFILE_ID } from '../profiles/CharacterProfile';
import {
  DEFAULT_EXPRESSION_ANIMATION,
  DEFAULT_INTERACTION_PREFS,
} from '../utils/storage';
import { SpatialPresenterCharacter } from './SpatialPresenterCharacter';

interface RobotCanvas3DProps {
  mode: PresentationMode;
  theme: Theme;
  characterId?: CharacterProfileId;
  expressionAnimation?: ExpressionAnimationPreferences;
  interaction?: InteractionPreferences;
  faceState: CommunicationState;
  expressionBlend?: ExpressionBlend;
  researchPhase: ResearchPhase;
  speechAmplitude: number;
  isSpeaking: boolean;
  acknowledgmentNonce: number;
  presenterGazeBias: { x: number; y: number };
  presenterPosture: 'neutral' | 'presenting' | 'listening' | 'paused';
  layoutType: PresentationLayoutType | null;
  activeView: PresentationViewType;
  selectedCardId: string | null;
  hasSelectedChartPoint: boolean;
  activeProcessStepIndex: number;
  activeSentenceIndex?: number;
  spokenText: string;
  lastUserMessage?: string;
  isPausedForReading?: boolean;
  reducedMotion: boolean;
  renderQuality: RenderQualityMode;
  selected3DObject: SpatialSelectionInfo | null;
  sceneCommand: SpatialSceneCommand | null;
  activePresentation: PresentationPayload | null;
  discoveredSources: PresentationSource[];
  connectionPairs: Array<[string, string]>;
  simulationValues?: Record<string, number>;
  cameraFallback: {
    characterScale: number;
    bodyReveal: number;
  };
  onSingleTap: () => void;
  onInterruptSpeaking: () => void;
  onSelectSpatialTarget: (id: string, kind: SpatialAnchorKind) => void;
  onSelect3DObject: (info: SpatialSelectionInfo | null) => void;
  onHover3DObject: (info: SpatialSelectionInfo | null) => void;
  onDomainResolved?: (domain: ExplainerSubjectDomain) => void;
  onDispatchSceneCommand?: (cmd: Omit<SpatialSceneCommand, 'nonce'>) => void;
  onAskAboutSelection?: (prompt: string) => void;
}

/**
 * Isolated WebGL host for the unified interactive 3D character & spatial laboratory.
 * Uses refs for live animation state so React updates never tear down or recreate the WebGL context.
 */
export const RobotCanvas3D: React.FC<RobotCanvas3DProps> = ({
  mode,
  theme,
  characterId = DEFAULT_CHARACTER_PROFILE_ID,
  expressionAnimation = DEFAULT_EXPRESSION_ANIMATION,
  interaction = DEFAULT_INTERACTION_PREFS,
  faceState,
  expressionBlend,
  researchPhase,
  speechAmplitude,
  isSpeaking,
  acknowledgmentNonce,
  presenterGazeBias,
  presenterPosture,
  layoutType,
  activeView,
  selectedCardId,
  hasSelectedChartPoint,
  activeProcessStepIndex,
  activeSentenceIndex = 0,
  spokenText,
  lastUserMessage = '',
  isPausedForReading = false,
  reducedMotion,
  renderQuality,
  selected3DObject,
  sceneCommand,
  activePresentation,
  discoveredSources,
  connectionPairs,
  simulationValues,
  cameraFallback,
  onSingleTap,
  onInterruptSpeaking,
  onSelectSpatialTarget,
  onSelect3DObject,
  onHover3DObject,
  onDomainResolved,
  onDispatchSceneCommand,
  onAskAboutSelection,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [callout, setCallout] = useState<Projected3DCallout | null>(null);

  const liveStateRef = useRef({
    mode,
    theme,
    characterId,
    expressionAnimation,
    interaction,
    faceState,
    expressionBlend,
    researchPhase,
    speechAmplitude,
    isSpeaking,
    acknowledgmentNonce,
    presenterGazeBias,
    presenterPosture,
    layoutType,
    activeView,
    selectedCardId,
    hasSelectedChartPoint,
    activeProcessStepIndex,
    activeSentenceIndex,
    spokenText,
    lastUserMessage,
    isPausedForReading,
    reducedMotion,
    renderQuality,
    selected3DObject,
    sceneCommand,
    activePresentation,
    discoveredSources,
    connectionPairs,
    simulationValues,
  });
  liveStateRef.current = {
    mode,
    theme,
    characterId,
    expressionAnimation,
    interaction,
    faceState,
    expressionBlend,
    researchPhase,
    speechAmplitude,
    isSpeaking,
    acknowledgmentNonce,
    presenterGazeBias,
    presenterPosture,
    layoutType,
    activeView,
    selectedCardId,
    hasSelectedChartPoint,
    activeProcessStepIndex,
    activeSentenceIndex,
    spokenText,
    lastUserMessage,
    isPausedForReading,
    reducedMotion,
    renderQuality,
    selected3DObject,
    sceneCommand,
    activePresentation,
    discoveredSources,
    connectionPairs,
    simulationValues,
  };

  const callbacksRef = useRef({
    onRobotTap: onSingleTap,
    onRobotInterrupt: onInterruptSpeaking,
    onSelectSpatialTarget,
    onSelect3DObject,
    onHover3DObject,
    onDomainResolved,
    onProjectedCallout: (next: Projected3DCallout | null) => {
      setCallout((prev) => {
        if (!next && !prev) return prev;
        if (!next || !next.visible) return null;
        if (
          prev &&
          prev.info.id === next.info.id &&
          Math.abs(prev.x - next.x) < 2 &&
          Math.abs(prev.y - next.y) < 2
        ) {
          return prev;
        }
        return next;
      });
    },
    onContextLost: () => setWebglFailed(true),
  });
  callbacksRef.current = {
    onRobotTap: onSingleTap,
    onRobotInterrupt: onInterruptSpeaking,
    onSelectSpatialTarget,
    onSelect3DObject,
    onHover3DObject,
    onDomainResolved,
    onProjectedCallout: callbacksRef.current.onProjectedCallout,
    onContextLost: () => setWebglFailed(true),
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container || webglFailed) return;

    let controller: SpatialSceneController | null = null;
    try {
      controller = new SpatialSceneController(
        container,
        () => liveStateRef.current,
        () => callbacksRef.current
      );
    } catch (err) {
      console.warn('[RobotCanvas3D] Falling back to 2D SVG face:', err);
      setWebglFailed(true);
    }

    return () => {
      controller?.dispose();
    };
  }, [webglFailed]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (mode !== 'intelligence') return;
    if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      onDispatchSceneCommand?.({
        type: 'zoom_in',
        targetId: selected3DObject?.id,
      });
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault();
      onDispatchSceneCommand?.({ type: 'zoom_out' });
    } else if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      onDispatchSceneCommand?.({ type: 'reset_view' });
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      onDispatchSceneCommand?.({
        type: 'rotate_model',
        targetId:
          selected3DObject?.parentObjectId ||
          selected3DObject?.id ||
          'explainer_model',
        deltaYaw: -Math.PI * 0.25,
        deltaPitch: 0,
      });
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      onDispatchSceneCommand?.({
        type: 'rotate_model',
        targetId:
          selected3DObject?.parentObjectId ||
          selected3DObject?.id ||
          'explainer_model',
        deltaYaw: Math.PI * 0.25,
        deltaPitch: 0,
      });
    } else if (e.key === 'Enter' && selected3DObject && onAskAboutSelection) {
      e.preventDefault();
      const metric = selected3DObject.metricValue
        ? ` (${selected3DObject.metricValue})`
        : '';
      onAskAboutSelection(`Explain "${selected3DObject.label}"${metric}.`);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onSelect3DObject(null);
    }
  };

  if (webglFailed) {
    return (
      <div className="w-full h-full flex items-center justify-center">
        <SpatialPresenterCharacter
          characterId={characterId}
          state={faceState}
          theme={theme}
          expressionBlend={expressionBlend}
          speechAmplitude={speechAmplitude}
          isSpeaking={isSpeaking}
          acknowledgmentNonce={acknowledgmentNonce}
          characterScale={cameraFallback.characterScale}
          bodyReveal={cameraFallback.bodyReveal}
          presenterGazeBias={presenterGazeBias}
          presenterPosture={presenterPosture}
          reducedMotion={reducedMotion}
          onSingleTap={onSingleTap}
          onInterruptSpeaking={onInterruptSpeaking}
        />
      </div>
    );
  }

  return (
    <div
      className="relative w-full h-full select-none outline-none"
      tabIndex={mode === 'intelligence' ? 0 : -1}
      onKeyDown={handleKeyDown}
      role="region"
      aria-label={
        mode === 'intelligence'
          ? 'Interactive 3D spatial workspace. Drag panels to move, drag 3D models to rotate, scroll to zoom, or use Arrow keys, plus, minus, and R to reset.'
          : `Face AI 3D companion, ${faceState}`
      }
    >
      <div ref={mountRef} className="w-full h-full" />

      {/* Projected 3D Element Callout (high-contrast crisp surface, zero blur over WebGL) */}
      {callout && callout.visible && mode === 'intelligence' && (
        <div
          className="pointer-events-none absolute top-0 left-0 z-10 max-w-[230px] rounded-lg px-2.5 py-1.5 bg-white dark:bg-[#0A1628] border border-[#2563EB]/40 dark:border-[#22D3EE]/55 text-[#111111] dark:text-slate-100 shadow-sm"
          style={{
            transform: `translate3d(${Math.round(callout.x)}px, ${Math.round(
              callout.y
            )}px, 0) translate(-50%, -100%)`,
          }}
        >
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[11px] font-semibold truncate">
              {callout.info.label}
            </span>
            {callout.info.metricValue && (
              <span className="text-[11px] font-mono tabular-nums font-semibold text-[#2563EB] dark:text-[#22D3EE] shrink-0">
                {callout.info.metricValue}
              </span>
            )}
          </div>
          {callout.info.subtitle && (
            <div className="text-[10px] text-[#76767C] dark:text-slate-400 truncate">
              {callout.info.subtitle}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

