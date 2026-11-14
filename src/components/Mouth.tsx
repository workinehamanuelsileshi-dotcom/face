import React from 'react';
import { FaceState, Theme } from '../types';

interface MouthProps {
  state: FaceState;
  theme: Theme;
  speakingPhase: number;
}

export const Mouth: React.FC<MouthProps> = ({ state, theme, speakingPhase }) => {
  const elementColor = theme === 'dark' ? '#F4F4F5' : '#09090B';

  const isSleeping = state === 'sleeping';
  const isSpeaking = state === 'speaking';
  const isHappy = state === 'happy';
  const isCurious = state === 'curious';
  const isConfused = state === 'confused';
  const isSurprised = state === 'surprised';
  const isConcerned = state === 'concerned';
  const isListening = state === 'listening';
  const isThinking = state === 'thinking';

  const getMouthPath = () => {
    if (isSleeping) {
      return "M 172 296 Q 200 300 228 296";
    }
    if (isSpeaking) {
      switch (speakingPhase) {
        case 0:
          return "M 176 284 Q 200 342 224 284 Q 200 314 176 284";
        case 1:
          return "M 182 290 Q 200 324 218 290 Q 200 306 182 290";
        case 2:
          return "M 172 280 Q 200 348 228 280 Q 200 320 172 280";
        default:
          return "M 178 288 Q 200 332 222 288 Q 200 310 178 288";
      }
    }
    if (isHappy || state === 'idle') {
      return "M 158 286 Q 200 338 242 286";
    }
    if (isCurious) {
      return "M 176 292 Q 200 322 224 292";
    }
    if (isConfused) {
      return "M 166 298 Q 186 280 206 312 Q 216 292 226 298";
    }
    if (isSurprised) {
      return "M 178 278 A 18 24 0 1 1 222 278 A 18 24 0 1 1 178 278";
    }
    if (isConcerned) {
      return "M 166 306 Q 200 280 234 306";
    }
    if (isListening || isThinking) {
      return "M 172 294 Q 200 308 228 294";
    }
    return "M 158 286 Q 200 338 242 286";
  };

  return (
    <g style={{ willChange: 'transform' }}>
      <path
        d={getMouthPath()}
        fill={isSurprised || isSpeaking ? elementColor : 'none'}
        stroke={elementColor}
        strokeWidth={isSurprised || isSpeaking ? "2" : "6"}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ willChange: 'd, fill, stroke', transition: 'd 0.16s cubic-bezier(0.16, 1, 0.3, 1)' }}
      />
    </g>
  );
};
