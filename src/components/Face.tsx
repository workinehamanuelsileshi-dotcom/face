import React, { useEffect, useId, useRef, useState } from 'react';
import { CommunicationState, Theme } from '../types';
import { Eye } from './Eye';
import { Eyebrows } from './Eyebrows';
import { Mouth } from './Mouth';
import { useFaceAnimationController } from '../controllers/FaceAnimationController';
import { useFaceInteractionController } from '../controllers/FaceInteractionController';

interface FaceProps {
  state: CommunicationState;
  theme: Theme;
  speechAmplitude?: number;
  isSpeaking?: boolean;
  acknowledgmentNonce?: number;
  presenterGazeBias?: { x: number; y: number };
  onSingleTap?: () => void;
  onInterruptSpeaking?: () => void;
}

export const Face: React.FC<FaceProps> = ({
  state,
  theme,
  speechAmplitude = 0,
  isSpeaking = false,
  acknowledgmentNonce = 0,
  presenterGazeBias = { x: 0, y: 0 },
  onSingleTap,
  onInterruptSpeaking,
}) => {
  const gradId = useId().replace(/:/g, '');
  const faceContainerRef = useRef<HTMLDivElement | null>(null);

  const [reducedMotion, setReducedMotion] = useState(false);
  const [acknowledging, setAcknowledging] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mediaQuery.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mediaQuery.addEventListener('change', handler);
    return () => mediaQuery.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    if (acknowledgmentNonce <= 0) return;
    setAcknowledging(true);
    const id = setTimeout(() => setAcknowledging(false), 580);
    return () => clearTimeout(id);
  }, [acknowledgmentNonce]);

  const {
    mousePos,
    proximity,
    isPressing,
    handlePointerDown,
    handlePointerUpOrCancel,
  } = useFaceInteractionController({
    faceContainerRef,
    state,
    reducedMotion,
    onSingleTap,
    onInterruptSpeaking,
  });

  const {
    blinkingActive,
    autonomousGaze,
    nodOffsetY,
    speakingPhase,
    mouthOpenness,
    containerMotionClass,
    stateConfig,
  } = useFaceAnimationController({
    state,
    isSpeaking,
    speechAmplitude,
    reducedMotion,
  });

  const effectiveProximity = state === 'idle' ? proximity : 0;

  // Cursor gaze only contributes when state === 'idle' (never interferes with listening, thinking, or speaking)
  const cursorFactor = stateConfig.allowCursorTracking
    ? stateConfig.followIntensity * (1 + effectiveProximity * 0.1)
    : 0;

  const baseGazeX =
    mousePos.x * cursorFactor +
    stateConfig.fixedOffsetX +
    autonomousGaze.x +
    presenterGazeBias.x;
  const baseGazeY =
    mousePos.y * cursorFactor +
    stateConfig.fixedOffsetY +
    autonomousGaze.y +
    presenterGazeBias.y;

  const rigX = baseGazeX * stateConfig.headFollowScale;
  const rigY = baseGazeY * stateConfig.headFollowScale + nodOffsetY;

  const surfaceGradientStops =
    theme === 'dark'
      ? ['#1F1F23', '#17171A', '#111113']
      : ['#FFFFFF', '#FAFAFA', '#EFEFEF'];

  const containerShadowClass =
    theme === 'dark'
      ? 'shadow-[0_24px_64px_-18px_rgba(0,0,0,0.75)]'
      : 'shadow-[0_24px_60px_-20px_rgba(17,17,17,0.16),0_4px_16px_-4px_rgba(17,17,17,0.06)]';

  return (
    <div className="relative flex items-center justify-center">
      <div
        ref={faceContainerRef}
        role="button"
        aria-label="Face AI interactive surface"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (state === 'speaking') onInterruptSpeaking?.();
            else onSingleTap?.();
          }
        }}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        className={`relative flex items-center justify-center select-none aspect-square rounded-full border ${
          state === 'listening'
            ? 'border-[#647F9B]/75 dark:border-[#7894B2]/80'
            : effectiveProximity > 0.35
            ? 'border-[#111111]/20 dark:border-zinc-700'
            : 'border-[#EAEAEA] dark:border-zinc-800'
        } w-[72vw] max-w-[320px] sm:w-[360px] sm:max-w-[380px] lg:w-[410px] lg:max-w-[420px] ${containerShadowClass} cursor-pointer overflow-hidden transition-[border-color,box-shadow,transform] duration-300 ${
          isPressing ? 'scale-[0.988]' : ''
        } ${containerMotionClass}`}
        style={{ touchAction: 'manipulation' }}
      >
        <svg
          viewBox="0 0 400 400"
          className="w-full h-full overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id={`face-surface-${gradId}`} cx="38%" cy="32%" r="72%">
              <stop offset="0%" stopColor={surfaceGradientStops[0]} />
              <stop offset="65%" stopColor={surfaceGradientStops[1]} />
              <stop offset="100%" stopColor={surfaceGradientStops[2]} />
            </radialGradient>
            <linearGradient id={`face-rim-${gradId}`} x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor="#FFFFFF"
                stopOpacity={theme === 'dark' ? '0.07' : '0.9'}
              />
              <stop offset="85%" stopColor="#000000" stopOpacity="0" />
              <stop
                offset="100%"
                stopColor="#000000"
                stopOpacity={theme === 'dark' ? '0.28' : '0.04'}
              />
            </linearGradient>
          </defs>

          <circle
            data-face-part="surface"
            cx="200"
            cy="200"
            r="200"
            fill={`url(#face-surface-${gradId})`}
          />
          <circle
            cx="200"
            cy="200"
            r="198"
            fill="none"
            stroke={`url(#face-rim-${gradId})`}
            strokeWidth="3"
          />

          <g
            transform={`translate(${rigX}, ${rigY})`}
            style={{
              willChange: 'transform',
              transition: reducedMotion
                ? 'none'
                : `transform ${Math.max(160, stateConfig.transitionMs + 40)}ms cubic-bezier(0.16, 1, 0.3, 1)`,
            }}
          >
            <Eyebrows
              state={state}
              theme={theme}
              reducedMotion={reducedMotion}
              acknowledging={acknowledging}
              proximity={effectiveProximity}
            />

            <Eye
              side="left"
              state={state}
              theme={theme}
              gazeX={baseGazeX}
              gazeY={baseGazeY}
              gazeRangeScale={stateConfig.maxRangeScale}
              gazeTransitionMs={stateConfig.transitionMs}
              isBlinking={blinkingActive}
              reducedMotion={reducedMotion}
              proximity={effectiveProximity}
            />

            <Eye
              side="right"
              state={state}
              theme={theme}
              gazeX={baseGazeX}
              gazeY={baseGazeY}
              gazeRangeScale={stateConfig.maxRangeScale}
              gazeTransitionMs={stateConfig.transitionMs}
              isBlinking={blinkingActive}
              reducedMotion={reducedMotion}
              proximity={effectiveProximity}
            />

            <Mouth
              state={state}
              theme={theme}
              speakingPhase={speakingPhase}
              mouthOpenness={mouthOpenness}
              reducedMotion={reducedMotion}
            />
          </g>
        </svg>
      </div>
    </div>
  );
};
