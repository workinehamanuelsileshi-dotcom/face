import { useCallback, useEffect, useState } from 'react';

interface UseDiagramAnimationOptions {
  totalSteps: number;
  reducedMotion: boolean;
  autoPlay?: boolean;
  stepDurationMs?: number;
}

export function useDiagramAnimationController({
  totalSteps,
  reducedMotion,
  autoPlay = true,
  stepDurationMs = 2600,
}: UseDiagramAnimationOptions) {
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(autoPlay && !reducedMotion && totalSteps > 1);

  useEffect(() => {
    setActiveStepIndex(0);
    setIsPlaying(autoPlay && !reducedMotion && totalSteps > 1);
  }, [totalSteps, autoPlay, reducedMotion]);

  useEffect(() => {
    if (!isPlaying || reducedMotion || totalSteps <= 1) return;
    const timer = setInterval(() => {
      setActiveStepIndex((prev) => (prev + 1) % totalSteps);
    }, stepDurationMs);
    return () => clearInterval(timer);
  }, [isPlaying, reducedMotion, stepDurationMs, totalSteps]);

  const stepTo = useCallback(
    (index: number) => {
      if (totalSteps <= 0) return;
      setIsPlaying(false);
      setActiveStepIndex(((index % totalSteps) + totalSteps) % totalSteps);
    },
    [totalSteps]
  );

  const stepNext = useCallback(() => {
    if (totalSteps <= 0) return;
    setIsPlaying(false);
    setActiveStepIndex((prev) => (prev + 1) % totalSteps);
  }, [totalSteps]);

  const stepPrev = useCallback(() => {
    if (totalSteps <= 0) return;
    setIsPlaying(false);
    setActiveStepIndex((prev) => (prev - 1 + totalSteps) % totalSteps);
  }, [totalSteps]);

  const togglePlay = useCallback(() => {
    if (totalSteps <= 1) return;
    setIsPlaying((prev) => !prev);
  }, [totalSteps]);

  return {
    activeStepIndex,
    isPlaying,
    setActiveStepIndex,
    setIsPlaying,
    stepTo,
    stepNext,
    stepPrev,
    togglePlay,
  };
}
