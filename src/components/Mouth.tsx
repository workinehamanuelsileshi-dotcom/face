import React from 'react';
import { CommunicationState, Theme } from '../types';

interface MouthProps {
  state: CommunicationState;
  theme: Theme;
  speakingPhase: number;
  mouthOpenness?: number;
  reducedMotion?: boolean;
}

export const Mouth: React.FC<MouthProps> = ({
  state,
  theme,
  speakingPhase,
  mouthOpenness = 0,
  reducedMotion = false,
}) => {
  const elementColor = theme === 'dark' ? '#F5F5F5' : '#111111';

  const getMouthPath = () => {
    if (state === 'speaking') {
      const widthShapes = [21, 17, 25, 16, 23];
      const baseHalfW = widthShapes[speakingPhase % widthShapes.length];
      const amp = Math.max(0.08, Math.min(1, mouthOpenness));
      const halfW = baseHalfW + amp * 4.5;
      const topY = 288 - amp * 2.5;
      const bottomDepth = 299 + amp * 36;
      const innerLidY = 292 + amp * 14;
      return `M ${200 - halfW} ${topY} Q 200 ${bottomDepth} ${200 + halfW} ${topY} Q 200 ${innerLidY} ${200 - halfW} ${topY}`;
    }

    if (state === 'listening') {
      return 'M 174 291 Q 200 308 226 291';
    }

    if (state === 'thinking') {
      return 'M 177 294 Q 200 299 223 294';
    }

    if (state === 'understanding') {
      return 'M 168 289 Q 200 318 232 289';
    }

    // Idle: calm, composed neutral curve
    return 'M 166 289 Q 200 315 234 289';
  };

  const isFilledShape = state === 'speaking';

  return (
    <g data-face-part="mouth" style={{ willChange: 'transform' }}>
      <path
        d={getMouthPath()}
        fill={isFilledShape ? elementColor : 'none'}
        stroke={elementColor}
        strokeWidth={isFilledShape ? 2 : 5.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{
          willChange: 'd, fill',
          transition: reducedMotion
            ? 'none'
            : isFilledShape
            ? 'd 0.085s linear'
            : 'd 0.22s cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      />
    </g>
  );
};
