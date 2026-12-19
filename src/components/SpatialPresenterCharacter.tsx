import React, { useId } from 'react';
import {
  CharacterProfileId,
  CommunicationState,
  ExpressionBlend,
  Theme,
} from '../types';
import { Face } from './Face';

interface SpatialPresenterCharacterProps {
  characterId?: CharacterProfileId;
  state: CommunicationState;
  theme: Theme;
  expressionBlend?: ExpressionBlend;
  speechAmplitude: number;
  isSpeaking: boolean;
  acknowledgmentNonce: number;
  characterScale: number;
  bodyReveal: number;
  presenterGazeBias: { x: number; y: number };
  presenterPosture: 'neutral' | 'presenting' | 'listening' | 'paused';
  reducedMotion: boolean;
  onSingleTap: () => void;
  onInterruptSpeaking: () => void;
}

export const SpatialPresenterCharacter: React.FC<SpatialPresenterCharacterProps> = ({
  state,
  theme,
  speechAmplitude,
  isSpeaking,
  acknowledgmentNonce,
  characterScale,
  bodyReveal,
  presenterGazeBias,
  presenterPosture,
  reducedMotion,
  onSingleTap,
  onInterruptSpeaking,
}) => {
  const bodyGradId = useId().replace(/:/g, '');
  const isPresenting = presenterPosture === 'presenting';
  const bodyVisible = bodyReveal > 0.02;

  // Match the uploaded 3D white character palette & soft studio volume in light and dark modes
  const bodyStops =
    theme === 'dark'
      ? ['#E4E4E9', '#C8C8D2', '#9C9CA8']
      : ['#FFFFFF', '#F3F3F6', '#DFDFE5'];

  const limbShadowStop = theme === 'dark' ? '#92929E' : '#D5D5DC';

  // Subtle upward presenter arm elevation when actively explaining spatial info
  const leftArmTransform = isPresenting
    ? 'rotate(-16deg) translate(2px, -6px)'
    : presenterPosture === 'listening'
    ? 'rotate(-4deg)'
    : 'rotate(0deg)';

  const rightArmTransform = isPresenting
    ? 'rotate(10deg) translate(-2px, -3px)'
    : 'rotate(0deg)';

  return (
    <div
      className="relative flex flex-col items-center justify-center select-none"
      style={{
        transform: `translate3d(0, ${bodyReveal * -14}px, 0) scale(${characterScale})`,
        transformOrigin: 'center center',
        willChange: 'transform',
      }}
    >
      {/* Existing Approved Face (always primary identity, never replaced) */}
      <div className="relative z-10">
        <Face
          state={state}
          theme={theme}
          speechAmplitude={speechAmplitude}
          isSpeaking={isSpeaking}
          acknowledgmentNonce={acknowledgmentNonce}
          presenterGazeBias={presenterGazeBias}
          onSingleTap={onSingleTap}
          onInterruptSpeaking={onInterruptSpeaking}
        />
      </div>

      {/* Matching 3D-shaded character body seamlessly revealed as the camera pulls back */}
      <div
        aria-hidden="true"
        className="relative z-0 -mt-[42px] pointer-events-none"
        style={{
          opacity: bodyReveal,
          transform: `translate3d(0, ${(1 - bodyReveal) * -28}px, 0) scaleY(${0.75 + bodyReveal * 0.25})`,
          transformOrigin: 'top center',
          height: bodyVisible ? '270px' : '0px',
          width: '320px',
          overflow: 'visible',
          transition: reducedMotion ? 'none' : 'height 320ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        {bodyVisible && (
          <svg
            viewBox="0 0 320 270"
            className="w-full h-full overflow-visible"
            aria-hidden="true"
          >
            <defs>
              <radialGradient id={`body-vol-${bodyGradId}`} cx="40%" cy="30%" r="72%">
                <stop offset="0%" stopColor={bodyStops[0]} />
                <stop offset="62%" stopColor={bodyStops[1]} />
                <stop offset="100%" stopColor={bodyStops[2]} />
              </radialGradient>
              <linearGradient id={`limb-vol-${bodyGradId}`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor={bodyStops[0]} />
                <stop offset="70%" stopColor={bodyStops[1]} />
                <stop offset="100%" stopColor={limbShadowStop} />
              </linearGradient>
              <radialGradient id={`floor-shadow-${bodyGradId}`} cx="50%" cy="50%" r="50%">
                <stop
                  offset="0%"
                  stopColor={theme === 'dark' ? '#000000' : '#111111'}
                  stopOpacity={theme === 'dark' ? '0.55' : '0.16'}
                />
                <stop offset="100%" stopColor="#000000" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Studio floor contact shadow */}
            <ellipse
              cx="160"
              cy="258"
              rx="86"
              ry="14"
              fill={`url(#floor-shadow-${bodyGradId})`}
            />

            {/* Left leg */}
            <rect
              x="108"
              y="178"
              width="42"
              height="74"
              rx="21"
              fill={`url(#limb-vol-${bodyGradId})`}
            />

            {/* Right leg */}
            <rect
              x="170"
              y="178"
              width="42"
              height="74"
              rx="21"
              fill={`url(#limb-vol-${bodyGradId})`}
            />

            {/* Left presenter arm (raises smoothly when presenting spatial cards) */}
            <g
              style={{
                transform: leftArmTransform,
                transformOrigin: '88px 54px',
                transition: reducedMotion
                  ? 'none'
                  : 'transform 520ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            >
              <path
                d="M 94 34 C 66 36, 48 64, 48 96 C 48 112, 54 128, 66 128 C 77 128, 82 114, 84 96 C 86 80, 92 66, 102 60 Z"
                fill={`url(#limb-vol-${bodyGradId})`}
              />
            </g>

            {/* Right presenter arm */}
            <g
              style={{
                transform: rightArmTransform,
                transformOrigin: '232px 54px',
                transition: reducedMotion
                  ? 'none'
                  : 'transform 520ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            >
              <path
                d="M 226 34 C 254 36, 272 64, 272 96 C 272 112, 266 128, 254 128 C 243 128, 238 114, 236 96 C 234 80, 228 66, 218 60 Z"
                fill={`url(#limb-vol-${bodyGradId})`}
              />
            </g>

            {/* Rounded matte-white torso matching reference character silhouette */}
            <path
              d="M 96 14 C 96 6, 224 6, 224 14 C 242 36, 248 94, 240 144 C 234 182, 204 202, 160 202 C 116 202, 86 182, 80 144 C 72 94, 78 36, 96 14 Z"
              fill={`url(#body-vol-${bodyGradId})`}
            />

            {/* Soft neck shadow directly beneath circular Face */}
            <ellipse
              cx="160"
              cy="14"
              rx="62"
              ry="12"
              fill={theme === 'dark' ? '#000000' : '#111111'}
              opacity={theme === 'dark' ? 0.25 : 0.08}
            />
          </svg>
        )}
      </div>
    </div>
  );
};
