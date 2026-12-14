import { useCallback, useRef, useState } from 'react';
import { ExplanationDepth } from '../types';

export function useExplanationDepthController(initialDepth: ExplanationDepth = 'standard') {
  const [depth, setDepth] = useState<ExplanationDepth>(initialDepth);
  const depthRef = useRef<ExplanationDepth>(initialDepth);
  depthRef.current = depth;

  const updateDepth = useCallback((next: ExplanationDepth) => {
    depthRef.current = next;
    setDepth(next);
  }, []);

  return {
    depth,
    depthRef,
    setDepth: updateDepth,
  };
}
