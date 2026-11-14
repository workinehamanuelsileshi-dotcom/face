import React from 'react';
import { FaceState, Theme } from '../types';

interface EyeProps {
  side: 'left' | 'right';
  state: FaceState;
  theme: Theme;
  gazeX: number;
  gazeY: number;
  isBlinking: boolean;
}

export const Eye: React.FC<EyeProps> = ({ side, state, theme, gazeX, gazeY, isBlinking }) => {
  const elementColor = theme === 'dark' ? '#F4F4F5' : '#09090B';
  const contrastColor = theme === 'dark' ? '#121212' : '#FFFFFF';

  const isSleeping = state === 'sleeping';
  const isHappy = state === 'happy';
  const isCurious = state === 'curious';
  const isConfused = state === 'confused';
  const isSurprised = state === 'surprised';
  const isConcerned = state === 'concerned';
  const isListening = state === 'listening';

  const rx = isCurious ? 32 : isSurprised ? 36 : isConfused ? 28 : 30;
  const ry = isCurious ? 46 : isSurprised ? 50 : isConfused ? 35 : 44;

  const cx = side === 'left' ? 135 : 265;
  const cy = 175;

  const rotation = isConfused ? (side === 'left' ? -12 : 15) : 0;

  // Responsive gaze pupil clamping inside the eye oval
  const maxOffsetX = rx * 0.45;
  const maxOffsetY = ry * 0.45;
  const clampedGazeX = Math.max(-maxOffsetX, Math.min(maxOffsetX, gazeX * 0.45));
  const clampedGazeY = Math.max(-maxOffsetY, Math.min(maxOffsetY, gazeY * 0.45));

  return (
    <g
      transform={`rotate(${rotation} ${cx} ${cy})`}
      style={{ willChange: 'transform', transition: 'transform 0.2s cubic-bezier(0.16, 1, 0.3, 1)' }}
    >
      {/* Eye base oval */}
      <ellipse
        cx={cx}
        cy={cy}
        rx={rx}
        ry={isSleeping ? 3 : ry}
        fill={elementColor}
        style={{ willChange: 'transform, rx, ry', transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)' }}
      />

      {/* Pupil / Gaze responsive shift clamped inside oval */}
      {!isSleeping && !isBlinking && (
        <circle
          cx={cx + clampedGazeX}
          cy={cy + clampedGazeY}
          r="6.5"
          fill={contrastColor}
          style={{ willChange: 'cx, cy', transition: 'cx 0.08s ease-out, cy 0.08s ease-out' }}
        />
      )}

      {/* Happy closed-eye crescent arc */}
      {isHappy && !isSleeping && (
        <path
          d={`M ${cx - 32} ${cy} Q ${cx} ${cy + 40} ${cx + 32} ${cy}`}
          fill="none"
          stroke={contrastColor}
          strokeWidth="7"
          strokeLinecap="round"
        />
      )}

      {/* Eyelid articulation */}
      <path
        d={
          isSleeping
            ? `M ${cx - 32} ${cy} Q ${cx} ${cy + 10} ${cx + 32} ${cy}`
            : isBlinking
            ? `M ${cx - 32} ${cy} Q ${cx} ${cy + 22} ${cx + 32} ${cy}`
            : isConcerned
            ? `M ${cx - 32} ${cy - 25} Q ${cx} ${cy + 8} ${cx + 32} ${cy - 25}`
            : isConfused
            ? side === 'left'
              ? `M ${cx - 32} ${cy - 18} Q ${cx} ${cy + 12} ${cx + 32} ${cy - 8}`
              : `M ${cx - 32} ${cy - 8} Q ${cx} ${cy + 12} ${cx + 32} ${cy - 18}`
            : isListening
            ? `M ${cx - 32} ${cy - 38} Q ${cx} ${cy - 48} ${cx + 32} ${cy - 38}`
            : `M ${cx - 32} ${cy - 33} Q ${cx} ${cy - 41} ${cx + 32} ${cy - 33}`
        }
        fill={contrastColor}
        style={{ willChange: 'd', transition: 'd 0.15s cubic-bezier(0.16, 1, 0.3, 1)' }}
      />
    </g>
  );
};
