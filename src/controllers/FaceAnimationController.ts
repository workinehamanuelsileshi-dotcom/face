import { useEffect, useState } from 'react';
import { CommunicationState } from '../types';
import { getCommunicationStateConfig } from '../engines/FaceExpressionEngine';

interface UseFaceAnimationOptions {
  state: CommunicationState;
  isSpeaking: boolean;
  speechAmplitude: number;
  reducedMotion: boolean;
}

// Purposeful cognitive gaze waypoints when thinking
const THINKING_WAYPOINTS: Array<{ x: number; y: number; holdMs: number }> = [
  { x: 0.4, y: -0.8, holdMs: 240 },
  { x: 7.4, y: -5.2, holdMs: 1350 },
  { x: 1.2, y: -2.0, holdMs: 420 },
  { x: -6.4, y: -4.2, holdMs: 1300 },
  { x: 4.8, y: -2.6, holdMs: 1150 },
];

export function useFaceAnimationController({
  state,
  isSpeaking,
  speechAmplitude,
  reducedMotion,
}: UseFaceAnimationOptions) {
  const [isBlinking, setIsBlinking] = useState(false);
  const [isDoubleBlinking, setIsDoubleBlinking] = useState(false);
  const [autonomousGaze, setAutonomousGaze] = useState({ x: 0, y: 0 });
  const [speakingPhase, setSpeakingPhase] = useState(0);
  const [nodOffsetY, setNodOffsetY] = useState(0);

  const stateConfig = getCommunicationStateConfig(state);

  // 1. Natural blinking across all states (includes pause blinks)
  useEffect(() => {
    if (reducedMotion) {
      setIsBlinking(false);
      setIsDoubleBlinking(false);
      return;
    }

    const timers = new Set<ReturnType<typeof setTimeout>>();
    const schedule = (fn: () => void, delay: number) => {
      const id = setTimeout(() => {
        timers.delete(id);
        fn();
      }, delay);
      timers.add(id);
    };

    const [minMs, maxMs] = stateConfig.blinkIntervalRange;

    const triggerBlink = () => {
      setIsBlinking(true);
      schedule(() => {
        setIsBlinking(false);
        if (state === 'idle' && Math.random() < 0.16) {
          schedule(() => {
            setIsDoubleBlinking(true);
            schedule(() => setIsDoubleBlinking(false), 115);
          }, 140);
        }
      }, 120);

      const nextInterval = minMs + Math.random() * (maxMs - minMs);
      schedule(triggerBlink, nextInterval);
    };

    schedule(triggerBlink, 1200 + Math.random() * 1800);

    return () => {
      timers.forEach((id) => clearTimeout(id));
      timers.clear();
      setIsBlinking(false);
      setIsDoubleBlinking(false);
    };
  }, [reducedMotion, state, stateConfig.blinkIntervalRange]);

  // 2. Deliberate state-driven gaze movement (zero random twitching)
  useEffect(() => {
    if (reducedMotion) {
      setAutonomousGaze({ x: 0, y: 0 });
      return;
    }

    const timers = new Set<ReturnType<typeof setTimeout>>();
    const schedule = (fn: () => void, delay: number) => {
      const id = setTimeout(() => {
        timers.delete(id);
        fn();
      }, delay);
      timers.add(id);
    };

    if (state === 'thinking') {
      let stepIdx = 0;
      const stepThinkingGaze = () => {
        const wp = THINKING_WAYPOINTS[stepIdx % THINKING_WAYPOINTS.length];
        setAutonomousGaze({ x: wp.x, y: wp.y });
        stepIdx += 1;
        schedule(stepThinkingGaze, wp.holdMs);
      };
      stepThinkingGaze();
    } else if (state === 'speaking') {
      // Restrained natural eye emphasis while speaking (never distracting)
      const speechSteps = [
        { x: 0, y: 0 },
        { x: 1.8, y: -0.6 },
        { x: 0, y: 0 },
        { x: -1.8, y: -0.4 },
      ];
      let idx = 0;
      const tickSpeakGaze = () => {
        setAutonomousGaze(speechSteps[idx % speechSteps.length]);
        idx += 1;
        schedule(tickSpeakGaze, 900 + Math.random() * 550);
      };
      tickSpeakGaze();
    } else if (state === 'idle') {
      // Ultra-subtle occasional glance back & forth only when calmly idle
      const runIdleGlance = () => {
        const dir = Math.random() < 0.5 ? -1 : 1;
        setAutonomousGaze({ x: dir * 2.2, y: -0.6 });
        schedule(() => setAutonomousGaze({ x: 0, y: 0 }), 750);
        schedule(runIdleGlance, 4500 + Math.random() * 3500);
      };
      schedule(runIdleGlance, 3200);
    } else {
      // Listening & understanding keep crisp, attentive center gaze
      setAutonomousGaze({ x: 0, y: 0 });
    }

    return () => {
      timers.forEach((id) => clearTimeout(id));
      timers.clear();
    };
  }, [reducedMotion, state]);

  // 3. Subtle acknowledgment dip + soft blink on entering 'understanding'
  useEffect(() => {
    if (reducedMotion || state !== 'understanding') {
      setNodOffsetY(0);
      return;
    }

    setNodOffsetY(3.2);
    const t1 = setTimeout(() => setNodOffsetY(-0.6), 210);
    const t2 = setTimeout(() => setNodOffsetY(0), 420);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [reducedMotion, state]);

  // 4. Organic speech mouth syllable cadence tied to real active speech
  useEffect(() => {
    if (state !== 'speaking' && !isSpeaking) {
      setSpeakingPhase(0);
      return;
    }
    if (reducedMotion) return;

    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      setSpeakingPhase((prev) => (prev + (Math.random() < 0.3 ? 2 : 1)) % 5);
      timer = setTimeout(tick, 100 + Math.round(Math.random() * 65));
    };
    timer = setTimeout(tick, 100);
    return () => clearTimeout(timer);
  }, [state, isSpeaking, reducedMotion]);

  const containerMotionClass =
    reducedMotion || state !== 'idle' ? '' : 'animate-breath';

  const blinkingActive = isBlinking || isDoubleBlinking;
  const effectiveMouthOpenness =
    state === 'speaking' || isSpeaking
      ? Math.max(0.08, Math.min(1, speechAmplitude))
      : 0;

  return {
    blinkingActive,
    autonomousGaze,
    nodOffsetY,
    speakingPhase,
    mouthOpenness: effectiveMouthOpenness,
    containerMotionClass,
    stateConfig,
  };
}
