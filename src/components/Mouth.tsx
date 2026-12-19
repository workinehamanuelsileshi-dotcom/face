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
      const widthShapes = [19, 16, 21, 15, 20];
      const baseHalfW = widthShapes[speakingPhase % widthShapes.length];
      const amp = Math.max(0.08, Math.min(0.85, mouthOpenness));
      const halfW = baseHalfW + amp * 2.5;
      const topY = 264 - amp * 1.5;
      const bottomDepth = 272 + amp * 18;
      const innerLidY = 268 + amp * 7;
      return `M ${200 - halfW} ${topY} Q 200 ${bottomDepth} ${200 + halfW} ${topY} Q 200 ${innerLidY} ${200 - halfW} ${topY}`;
    }

    if (state === 'listening') {
      return 'M 178 262 Q 200 282 222 262';
    }

    if (state === 'thinking') {
      return 'M 182 264 Q 200 274 218 264';
    }

    if (state === 'understanding') {
      return 'M 177 261 Q 200 283 223 261';
    }

    // Idle: tiny crisp curved signature smile matching Reference Image 1
    return 'M 178 261 Q 200 282 222 261';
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
