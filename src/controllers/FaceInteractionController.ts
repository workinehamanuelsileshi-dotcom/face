import React, { useEffect, useRef, useState } from 'react';
import { CommunicationState } from '../types';
import { getCommunicationStateConfig } from '../engines/FaceExpressionEngine';

interface UseFaceInteractionOptions {
  faceContainerRef: React.RefObject<HTMLDivElement | null>;
  state: CommunicationState;
  reducedMotion: boolean;
  onSingleTap?: () => void;
  onInterruptSpeaking?: () => void;
}

export function useFaceInteractionController({
  faceContainerRef,
  state,
  reducedMotion,
  onSingleTap,
  onInterruptSpeaking,
}: UseFaceInteractionOptions) {
  const [cursorGaze, setCursorGaze] = useState({ x: 0, y: 0 });
  const [proximity, setProximity] = useState(0);
  const [isPressing, setIsPressing] = useState(false);

  const stateConfig = getCommunicationStateConfig(state);
  const trackingAllowed = stateConfig.allowCursorTracking && !reducedMotion;

  const targetGazeRef = useRef({ x: 0, y: 0 });
  const currentGazeRef = useRef({ x: 0, y: 0 });
  const targetProxRef = useRef(0);
  const currentProxRef = useRef(0);
  const lerpRafRef = useRef<number | null>(null);
  const pointerDownPosRef = useRef<{ x: number; y: number; time: number } | null>(null);

  // Smooth rAF interpolation for restrained cursor tracking (returns smoothly to 0 when leaving or when state locks out tracking)
  useEffect(() => {
    let active = true;

    const runLerp = () => {
      if (!active) return;
      const lerpFactor = 0.14;

      const tx = trackingAllowed ? targetGazeRef.current.x : 0;
      const ty = trackingAllowed ? targetGazeRef.current.y : 0;
      const tp = trackingAllowed ? targetProxRef.current : 0;

      const nx =
        currentGazeRef.current.x + (tx - currentGazeRef.current.x) * lerpFactor;
      const ny =
        currentGazeRef.current.y + (ty - currentGazeRef.current.y) * lerpFactor;
      const np =
        currentProxRef.current + (tp - currentProxRef.current) * lerpFactor;

      const settled =
        Math.abs(tx - nx) < 0.02 &&
        Math.abs(ty - ny) < 0.02 &&
        Math.abs(tp - np) < 0.005;

      if (settled) {
        currentGazeRef.current = { x: tx, y: ty };
        currentProxRef.current = tp;
        setCursorGaze({ x: tx, y: ty });
        setProximity(tp);
        lerpRafRef.current = null;
        return;
      }

      currentGazeRef.current = { x: nx, y: ny };
      currentProxRef.current = np;
      setCursorGaze({ x: nx, y: ny });
      setProximity(np);
      lerpRafRef.current = requestAnimationFrame(runLerp);
    };

    const ensureLoop = () => {
      if (lerpRafRef.current === null) {
        lerpRafRef.current = requestAnimationFrame(runLerp);
      }
    };

    if (!trackingAllowed) {
      targetGazeRef.current = { x: 0, y: 0 };
      targetProxRef.current = 0;
      ensureLoop();
      return () => {
        active = false;
        if (lerpRafRef.current !== null) {
          cancelAnimationFrame(lerpRafRef.current);
          lerpRafRef.current = null;
        }
      };
    }

    let touchDecayTimer: ReturnType<typeof setTimeout> | null = null;

    const updateTargetFromClient = (clientX: number, clientY: number, isTouch: boolean) => {
      const rect = faceContainerRef.current?.getBoundingClientRect();
      const centerX = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
      const centerY = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
      const faceRadius = rect ? rect.width / 2 : 180;

      const dx = clientX - centerX;
      const dy = clientY - centerY;
      const distance = Math.hypot(dx, dy);

      const nearBoundary = faceRadius * 1.6;
      const nextProx =
        distance < nearBoundary
          ? Math.max(0, Math.min(1, 1 - distance / nearBoundary))
          : 0;

      const scaleRefX = Math.max(window.innerWidth * 0.48, faceRadius * 2.6);
      const scaleRefY = Math.max(window.innerHeight * 0.48, faceRadius * 2.4);

      const normX = Math.max(-1, Math.min(1, dx / scaleRefX));
      const normY = Math.max(-1, Math.min(1, dy / scaleRefY));

      // Restrained natural eye range (max +-10.5px X, +-7.5px Y)
      targetGazeRef.current = { x: normX * 10.5, y: normY * 7.5 };
      targetProxRef.current = isTouch ? Math.max(0.25, nextProx) : nextProx;
      ensureLoop();
    };

    const resetTargets = () => {
      targetGazeRef.current = { x: 0, y: 0 };
      targetProxRef.current = 0;
      ensureLoop();
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') {
        updateTargetFromClient(e.clientX, e.clientY, false);
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!t) return;
      updateTargetFromClient(t.clientX, t.clientY, true);
      if (touchDecayTimer) clearTimeout(touchDecayTimer);
      touchDecayTimer = setTimeout(resetTargets, 1600);
    };

    const handleMouseLeave = () => {
      resetTargets();
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    document.addEventListener('mouseleave', handleMouseLeave);

    return () => {
      active = false;
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('touchmove', handleTouchMove);
      document.removeEventListener('mouseleave', handleMouseLeave);
      if (touchDecayTimer) clearTimeout(touchDecayTimer);
      if (lerpRafRef.current !== null) {
        cancelAnimationFrame(lerpRafRef.current);
        lerpRafRef.current = null;
      }
    };
  }, [faceContainerRef, reducedMotion, trackingAllowed]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    setIsPressing(true);
    pointerDownPosRef.current = {
      x: e.clientX,
      y: e.clientY,
      time: performance.now(),
    };
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    setIsPressing(false);

    if (e.pointerType === 'mouse' && e.button !== 0) {
      pointerDownPosRef.current = null;
      return;
    }

    const start = pointerDownPosRef.current;
    pointerDownPosRef.current = null;
    if (!start) return;

    const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y);
    if (moved > 14) return;

    if (state === 'speaking') {
      onInterruptSpeaking?.();
    } else if (state === 'idle') {
      onSingleTap?.();
    }
  };

  return {
    mousePos: cursorGaze,
    proximity,
    isPressing,
    handlePointerDown,
    handlePointerUpOrCancel,
  };
}
