import { useEffect, useRef, useState } from 'react';
import { PresentationMode } from '../types';

interface SpatialCameraState {
  cameraDepth: number; // 0 = close-up face-only companion, 1 = pulled-back spatial intelligence
  tiltX: number;
  tiltY: number;
  characterScale: number;
  bodyReveal: number;
  stageReveal: number;
  isTransitioning: boolean;
}

export function useSpatialCameraController(
  mode: PresentationMode,
  reducedMotion: boolean
): SpatialCameraState {
  const targetDepth = mode === 'intelligence' ? 1 : 0;

  const [cameraDepth, setCameraDepth] = useState(targetDepth);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  const currentDepthRef = useRef(targetDepth);
  const targetDepthRef = useRef(targetDepth);
  targetDepthRef.current = targetDepth;

  const targetTiltRef = useRef({ x: 0, y: 0 });
  const currentTiltRef = useRef({ x: 0, y: 0 });

  // Smooth continuous rAF camera pullback / push-in interpolation
  useEffect(() => {
    if (reducedMotion) {
      currentDepthRef.current = targetDepth;
      setCameraDepth(targetDepth);
      return;
    }

    let rafId: number | null = null;
    let active = true;

    const step = () => {
      if (!active) return;
      const target = targetDepthRef.current;
      const current = currentDepthRef.current;
      const diff = target - current;

      if (Math.abs(diff) < 0.002) {
        currentDepthRef.current = target;
        setCameraDepth(target);
        return;
      }

      const next = current + diff * 0.09;
      currentDepthRef.current = next;
      setCameraDepth(next);
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => {
      active = false;
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [mode, reducedMotion, targetDepth]);

  // Subtle 3D perspective camera tilt from pointer movement when in spatial presentation mode
  useEffect(() => {
    if (reducedMotion || mode !== 'intelligence') {
      targetTiltRef.current = { x: 0, y: 0 };
      currentTiltRef.current = { x: 0, y: 0 };
      setTilt({ x: 0, y: 0 });
      return;
    }

    let rafId: number | null = null;
    let active = true;

    const stepTilt = () => {
      if (!active) return;
      const nx =
        currentTiltRef.current.x +
        (targetTiltRef.current.x - currentTiltRef.current.x) * 0.08;
      const ny =
        currentTiltRef.current.y +
        (targetTiltRef.current.y - currentTiltRef.current.y) * 0.08;

      if (
        Math.abs(targetTiltRef.current.x - nx) < 0.01 &&
        Math.abs(targetTiltRef.current.y - ny) < 0.01
      ) {
        currentTiltRef.current = { ...targetTiltRef.current };
        setTilt({ ...targetTiltRef.current });
        rafId = null;
        return;
      }

      currentTiltRef.current = { x: nx, y: ny };
      setTilt({ x: nx, y: ny });
      rafId = requestAnimationFrame(stepTilt);
    };

    const ensureTiltLoop = () => {
      if (rafId === null) rafId = requestAnimationFrame(stepTilt);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const normX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      const normY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
      targetTiltRef.current = {
        x: normX * 2.4,
        y: normY * -1.8,
      };
      ensureTiltLoop();
    };

    const onMouseLeave = () => {
      targetTiltRef.current = { x: 0, y: 0 };
      ensureTiltLoop();
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('mouseleave', onMouseLeave);

    return () => {
      active = false;
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('mouseleave', onMouseLeave);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [mode, reducedMotion]);

  const characterScale = 1 - cameraDepth * 0.44; // 1.0 -> 0.56 cleanly
  const bodyReveal = Math.max(0, Math.min(1, (cameraDepth - 0.12) / 0.68));
  const stageReveal = Math.max(0, Math.min(1, (cameraDepth - 0.25) / 0.72));
  const isTransitioning = Math.abs(targetDepth - cameraDepth) > 0.015;

  return {
    cameraDepth,
    tiltX: tilt.x * cameraDepth,
    tiltY: tilt.y * cameraDepth,
    characterScale,
    bodyReveal,
    stageReveal,
    isTransitioning,
  };
}
