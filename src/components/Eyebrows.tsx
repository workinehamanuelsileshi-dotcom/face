import React from 'react';
import { CommunicationState, Theme } from '../types';

interface EyebrowsProps {
  state: CommunicationState;
  theme: Theme;
  reducedMotion?: boolean;
  acknowledging?: boolean;
  proximity?: number;
}

export const Eyebrows: React.FC<EyebrowsProps> = ({
  state,
  theme,
  reducedMotion = false,
  acknowledging = false,
  proximity = 0,
}) => {
  const elementColor = theme === 'dark' ? '#F5F5F5' : '#111111';
  const lx = 136;
  const rx = 264;
  const baseY = 117;
  const span = 25;

  let leftPath = `M ${lx - span} ${baseY + 2} Q ${lx} ${baseY - 9} ${lx + span} ${baseY + 2}`;
  let rightPath = `M ${rx - span} ${baseY + 2} Q ${rx} ${baseY - 9} ${rx + span} ${baseY + 2}`;
  let leftTransform = `translate(0px, ${state === 'idle' ? (-proximity * 1.4).toFixed(2) : '0'}px)`;
  let rightTransform = leftTransform;

  if (state === 'listening') {
    leftTransform = 'translate(0px, -2.6px)';
    rightTransform = 'translate(0px, -2.6px)';
  } else if (state === 'thinking') {
    leftPath = `M ${lx - span} ${baseY + 1} Q ${lx} ${baseY - 4} ${lx + span} ${baseY + 4}`;
    rightPath = `M ${rx - span} ${baseY + 4} Q ${rx} ${baseY - 4} ${rx + span} ${baseY + 1}`;
    leftTransform = 'translate(1px, 1.5px) rotate(2.5deg)';
    rightTransform = 'translate(-1px, 1.5px) rotate(-2.5deg)';
  } else if (state === 'understanding' || acknowledging) {
    leftTransform = 'translate(0px, -2.2px)';
    rightTransform = 'translate(0px, -2.2px)';
  } else if (state === 'speaking') {
    leftTransform = 'translate(0px, -1px)';
    rightTransform = 'translate(0px, -1px)';
  }

  const transitionStyle = reducedMotion
    ? 'none'
    : 'transform 0.24s cubic-bezier(0.16, 1, 0.3, 1), d 0.24s cubic-bezier(0.16, 1, 0.3, 1)';

  return (
    <g aria-hidden="true">
      <path
        data-face-part="left-eyebrow"
        d={leftPath}
        fill="none"
        stroke={elementColor}
        strokeWidth={5.5}
        strokeLinecap="round"
        opacity={0.92}
        style={{
          transform: leftTransform,
          transformOrigin: `${lx}px ${baseY}px`,
          willChange: 'transform, d',
          transition: transitionStyle,
        }}
      />
      <path
        data-face-part="right-eyebrow"
        d={rightPath}
        fill="none"
        stroke={elementColor}
        strokeWidth={5.5}
        strokeLinecap="round"
        opacity={0.92}
        style={{
          transform: rightTransform,
          transformOrigin: `${rx}px ${baseY}px`,
          willChange: 'transform, d',
          transition: transitionStyle,
        }}
      />
    </g>
  );
};
