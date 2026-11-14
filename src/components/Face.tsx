import React, { useEffect, useState } from 'react';
import { FaceState, Theme } from '../types';
import { Eye } from './Eye';
import { Mouth } from './Mouth';

interface FaceProps {
  state: FaceState;
  theme: Theme;
  onClick?: () => void;
  onDoubleClick?: () => void;
  isSpeaking?: boolean;
  isListening?: boolean;
}

export const Face: React.FC<FaceProps> = ({
  state,
  theme,
  onClick,
  onDoubleClick,
  isSpeaking = false,
  isListening = false,
}) => {
  const [isBlinking, setIsBlinking] = useState(false);
  const [isDoubleBlinking, setIsDoubleBlinking] = useState(false);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const [reducedMotion, setReducedMotion] = useState(false);
  const [speakingPhase, setSpeakingPhase] = useState(0);
  const [saccadeOffset, setSaccadeOffset] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mediaQuery.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mediaQuery.addEventListener('change', handler);
    return () => mediaQuery.removeEventListener('change', handler);
  }, []);

  // Cursor position tracking for responsive gaze effect
  useEffect(() => {
    if (reducedMotion || state === 'sleeping') return;
    const handleMouseMove = (e: MouseEvent) => {
      const x = (e.clientX / window.innerWidth - 0.5) * 20;
      const y = (e.clientY / window.innerHeight - 0.5) * 16;
      setMousePos({ x, y });
    };
    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, [reducedMotion, state]);

  // Saccade animation for idle or listening state
  useEffect(() => {
    if (reducedMotion || (state !== 'idle' && state !== 'listening')) {
      setSaccadeOffset({ x: 0, y: 0 });
      return;
    }

    let timeoutId: NodeJS.Timeout;
    const triggerSaccade = () => {
      const newX = (Math.random() - 0.5) * 8;
      const newY = (Math.random() - 0.5) * 6;
      setSaccadeOffset({ x: newX, y: newY });

      const nextTime = Math.random() * 2500 + 2000;
      timeoutId = setTimeout(triggerSaccade, nextTime);
    };

    const initialDelay = Math.random() * 1500 + 1000;
    timeoutId = setTimeout(triggerSaccade, initialDelay);

    return () => clearTimeout(timeoutId);
  }, [reducedMotion, state]);

  // Natural blinking with variable timing
  useEffect(() => {
    if (reducedMotion) return;

    let timeoutId: NodeJS.Timeout;
    const triggerBlink = () => {
      if (state === 'sleeping' || state === 'listening' || state === 'speaking' || state === 'thinking') return;
      setIsBlinking(true);
      setTimeout(() => {
        setIsBlinking(false);
        if (Math.random() < 0.3) {
          setTimeout(() => {
            setIsDoubleBlinking(true);
            setTimeout(() => setIsDoubleBlinking(false), 120);
          }, 140);
        }
      }, 130);

      const nextTime = Math.random() * 3200 + 3000;
      timeoutId = setTimeout(triggerBlink, nextTime);
    };

    timeoutId = setTimeout(triggerBlink, 2000);
    return () => clearTimeout(timeoutId);
  }, [reducedMotion, state]);

  // Speaking mouth articulation
  useEffect(() => {
    if (state !== 'speaking' && !isSpeaking) return;
    if (reducedMotion) return;
    const interval = setInterval(() => {
      setSpeakingPhase((prev) => (prev + 1) % 4);
    }, 160);
    return () => clearInterval(interval);
  }, [state, isSpeaking, reducedMotion]);

  const isThinking = state === 'thinking';
  const baseGazeX = isThinking ? Math.sin(Date.now() / 500) * 5 : mousePos.x;
  const baseGazeY = isThinking ? -4 : mousePos.y;

  const gazeX = baseGazeX + (state === 'idle' || state === 'listening' ? saccadeOffset.x : 0);
  const gazeY = baseGazeY + (state === 'idle' || state === 'listening' ? saccadeOffset.y : 0);
  const blinkingActive = isBlinking || isDoubleBlinking || state === 'sleeping';

  const showAudioWave = isSpeaking || isListening || state === 'speaking' || state === 'listening';

  return (
    <div className="relative flex items-center justify-center">
      {/* SVG-based audio wave ring indicating audio activity */}
      {showAudioWave && !reducedMotion && (
        <>
          <div
            className="absolute -inset-5 rounded-full border-2 border-zinc-400/30 dark:border-zinc-500/30 animate-ping pointer-events-none"
            style={{ animationDuration: '2.5s' }}
          />
          <div
            className="absolute -inset-10 rounded-full border border-dashed border-zinc-300/25 dark:border-zinc-600/25 animate-pulse pointer-events-none"
            style={{ animationDuration: '1.8s' }}
          />
        </>
      )}

      <div
        onClick={onClick}
        onDoubleClick={onDoubleClick}
        className={`relative flex items-center justify-center cursor-pointer select-none transition-transform duration-700 w-[78vw] max-w-[400px] sm:w-[32vw] sm:max-w-[440px] aspect-square rounded-full bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800/80 shadow-2xl overflow-hidden group ${
          !reducedMotion ? 'animate-breath' : ''
        }`}
      >
        {/* Thinking orbital motion */}
        {isThinking && (
          <div className="absolute inset-4 rounded-full border border-dashed border-zinc-300/40 dark:border-zinc-700/40 animate-spin pointer-events-none" style={{ animationDuration: '15s' }} />
        )}

        <svg
          viewBox="0 0 400 400"
          className="w-[88%] h-[88%] overflow-visible"
        >
          <g
            transform={`translate(${gazeX * 0.4}, ${gazeY * 0.4})`}
            style={{ willChange: 'transform', transition: 'transform 0.15s cubic-bezier(0.16, 1, 0.3, 1)' }}
          >
            {/* Left Eye */}
            <Eye side="left" state={state} theme={theme} gazeX={gazeX} gazeY={gazeY} isBlinking={blinkingActive} />

            {/* Right Eye */}
            <Eye side="right" state={state} theme={theme} gazeX={gazeX} gazeY={gazeY} isBlinking={blinkingActive} />

            {/* Mouth */}
            <Mouth state={state} theme={theme} speakingPhase={speakingPhase} />
          </g>
        </svg>
      </div>
    </div>
  );
};
