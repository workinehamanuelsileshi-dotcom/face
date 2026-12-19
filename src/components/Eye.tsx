import React from 'react';
import { CommunicationState, Theme } from '../types';

interface EyeProps {
  side: 'left' | 'right';
  state: CommunicationState;
  theme: Theme;
  gazeX: number;
  gazeY: number;
  gazeRangeScale?: number;
  gazeTransitionMs?: number;
  isBlinking: boolean;
  reducedMotion?: boolean;
  proximity?: number;
}

export const Eye: React.FC<EyeProps> = ({
  side,
  state,
  theme,
  gazeX,
  gazeY,
  gazeRangeScale = 0.85,
  gazeTransitionMs = 150,
  isBlinking,
  reducedMotion = false,
  proximity = 0,
}) => {
  // Preserve signature monochromatic eye palette and clean surface contrast
  const elementColor = theme === 'dark' ? '#F5F5F5' : '#111111';
  const pupilHighlightColor = theme === 'dark' ? '#141416' : '#FFFFFF';
  const eyelidMaskColor = theme === 'dark' ? '#161618' : '#FCFCFC';

  const isListening = state === 'listening';
  const isThinking = state === 'thinking';
  const isUnderstanding = state === 'understanding';
  const isSpeaking = state === 'speaking';

  // Circular glossy eye proportions matching Signature Face
  const baseRx = 34;
  const baseRy = 35;

  let stateRxFactor = 1;
  let stateRyFactor = 1;

  if (isListening) {
    stateRxFactor = 1.03;
    stateRyFactor = 1.04;
  } else if (isThinking) {
    stateRxFactor = 0.99;
    stateRyFactor = 0.95;
  } else if (isUnderstanding) {
    stateRxFactor = 1.01;
    stateRyFactor = 0.98;
  } else if (isSpeaking) {
    stateRxFactor = 1.01;
    stateRyFactor = 1.01;
  }

  const proximityLift =
    state === 'idle' ? 1 + Math.max(0, Math.min(1, proximity)) * 0.02 : 1;

  const rx = baseRx * stateRxFactor * proximityLift;
  const ry = baseRy * stateRyFactor * proximityLift;

  const cx = side === 'left' ? 140 : 260;
  const cy = 186;

  // Clamped subtle pupil motion cleanly inside eye contour
  const maxOffsetX = rx * 0.4 * gazeRangeScale;
  const maxOffsetY = ry * 0.36 * gazeRangeScale;
  const clampedGazeX = Math.max(-maxOffsetX, Math.min(maxOffsetX, gazeX * 0.62));
  const clampedGazeY = Math.max(-maxOffsetY, Math.min(maxOffsetY, gazeY * 0.56));

  const pupilRadius = 6.2;
  const highlightRadius = 2.6 + (state === 'idle' ? proximity * 0.25 : 0);

  // Subtle upper & lower eyelid geometry strictly across the 5 communication states
  const upperLidPath = isThinking
    ? `M ${cx - rx - 4} ${cy - ry * 0.68} Q ${cx} ${cy - ry * 0.46} ${cx + rx + 4} ${cy - ry * 0.68} L ${cx + rx + 4} ${cy - ry - 12} L ${cx - rx - 4} ${cy - ry - 12} Z`
    : isListening
    ? `M ${cx - rx - 4} ${cy - ry * 0.98} Q ${cx} ${cy - ry * 1.12} ${cx + rx + 4} ${cy - ry * 0.98} L ${cx + rx + 4} ${cy - ry - 12} L ${cx - rx - 4} ${cy - ry - 12} Z`
    : isUnderstanding
    ? `M ${cx - rx - 4} ${cy - ry * 0.8} Q ${cx} ${cy - ry * 0.94} ${cx + rx + 4} ${cy - ry * 0.8} L ${cx + rx + 4} ${cy - ry - 12} L ${cx - rx - 4} ${cy - ry - 12} Z`
    : `M ${cx - rx - 4} ${cy - ry * 0.88} Q ${cx} ${cy - ry * 1.02} ${cx + rx + 4} ${cy - ry * 0.88} L ${cx + rx + 4} ${cy - ry - 12} L ${cx - rx - 4} ${cy - ry - 12} Z`;

  const lowerLidPath = isUnderstanding
    ? `M ${cx - rx - 4} ${cy + ry * 0.72} Q ${cx} ${cy + ry * 0.56} ${cx + rx + 4} ${cy + ry * 0.72} L ${cx + rx + 4} ${cy + ry + 14} L ${cx - rx - 4} ${cy + ry + 14} Z`
    : isThinking
    ? `M ${cx - rx - 4} ${cy + ry * 0.8} Q ${cx} ${cy + ry * 0.68} ${cx + rx + 4} ${cy + ry * 0.8} L ${cx + rx + 4} ${cy + ry + 14} L ${cx - rx - 4} ${cy + ry + 14} Z`
    : `M ${cx - rx - 4} ${cy + ry * 0.95} Q ${cx} ${cy + ry * 1.06} ${cx + rx + 4} ${cy + ry * 0.95} L ${cx + rx + 4} ${cy + ry + 14} L ${cx - rx - 4} ${cy + ry + 14} Z`;

  const transitionTiming = reducedMotion
    ? 'none'
    : '0.24s cubic-bezier(0.16, 1, 0.3, 1)';

  return (
    <g data-face-part={`${side}-eye`}>
      <g
        style={{
          transform: `scaleY(${isBlinking ? 0.08 : 1})`,
          transformOrigin: `${cx}px ${cy}px`,
          willChange: 'transform',
          transition: reducedMotion
            ? 'none'
            : isBlinking
            ? 'transform 0.075s cubic-bezier(0.4, 0, 0.2, 1)'
            : 'transform 0.14s cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        <ellipse
          cx={cx}
          cy={cy}
          rx={rx}
          ry={ry}
          fill={elementColor}
          style={{
            willChange: 'rx, ry',
            transition: reducedMotion
              ? 'none'
              : `rx ${transitionTiming}, ry ${transitionTiming}`,
          }}
        />

        {!isBlinking && (
          <g
            data-face-part={`${side}-pupil`}
            style={{
              transform: `translate3d(${clampedGazeX}px, ${clampedGazeY}px, 0)`,
              willChange: 'transform',
              transition: reducedMotion
                ? 'none'
                : `transform ${gazeTransitionMs}ms cubic-bezier(0.22, 1, 0.36, 1)`,
            }}
          >
            <rect
              x={cx - pupilRadius * 2.1}
              y={cy - pupilRadius * 2.15}
              width={pupilRadius * 1.45}
              height={pupilRadius * 2.15}
              rx={2.4}
              fill={pupilHighlightColor}
              opacity={0.9}
            />
            <rect
              data-face-part={`${side}-highlight`}
              x={cx + pupilRadius * 0.72}
              y={cy - pupilRadius * 2.0}
              width={highlightRadius * 2.6}
              height={highlightRadius * 3.8}
              rx={2.0}
              fill={pupilHighlightColor}
              opacity={0.54 + (state === 'idle' ? proximity * 0.1 : 0.04)}
            />
          </g>
        )}

        {!isBlinking && (
          <path
            data-face-part={`${side}-upper-eyelid`}
            d={upperLidPath}
            fill={eyelidMaskColor}
            style={{
              willChange: 'd',
              transition: reducedMotion ? 'none' : `d ${transitionTiming}`,
            }}
          />
        )}

        {!isBlinking && (
          <path
            data-face-part={`${side}-lower-eyelid`}
            d={lowerLidPath}
            fill={eyelidMaskColor}
            style={{
              willChange: 'd',
              transition: reducedMotion ? 'none' : `d ${transitionTiming}`,
            }}
          />
        )}
      </g>
    </g>
  );
};
