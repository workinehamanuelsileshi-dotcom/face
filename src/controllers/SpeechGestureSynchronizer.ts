import * as THREE from 'three';
import { CommunicationState, PresentationMode } from '../types';
import { BodyGestureId } from './BodyGestureLibrary';
import { PresentationCue, RobotBehaviorContext } from './PresentationAwarenessController';

export interface GestureEnvelope {
  beatIntensity: number; // 0..1 smooth emphasis envelope returning cleanly to rest
  emphasisHold: number; // 0..1 sustained hold plateau for key explanatory takeaways
  activeSide: 'left' | 'right' | 'center';
  style: PresentationCue['gestureStyle'];
  behaviorContext: RobotBehaviorContext;
  cueNonce?: number;
  recommendedGesture?: BodyGestureId | null;
  isSpeechPaused?: boolean;
}

export interface SpeechGestureInput {
  dt: number;
  mode: PresentationMode;
  faceState: CommunicationState;
  isSpeaking: boolean;
  isPausedForReading?: boolean;
  speechAmplitude: number;
  presenterPosture: 'neutral' | 'presenting' | 'listening' | 'paused';
  cue: PresentationCue;
  reducedMotion: boolean;
}

/**
 * Synchronizes presenter gesture beats with meaningful spoken transitions,
 * holds/softens gracefully during natural speech pauses, and decays smoothly
 * back to neutral instead of looping mechanically.
 */
export class SpeechGestureSynchronizer {
  private lastCueNonce = -1;
  private beatTimer = 0;
  private beatDuration = 1.65;
  private currentIntensity = 0;
  private currentHold = 0;
  private wasSpeaking = false;
  private lowAmpPauseTimer = 0;

  update(input: SpeechGestureInput): GestureEnvelope {
    const {
      dt,
      mode,
      faceState,
      isSpeaking,
      isPausedForReading = false,
      speechAmplitude,
      presenterPosture,
      cue,
      reducedMotion,
    } = input;

    // Reset immediately on Listening, Paused, or user interruption
    if (
      faceState === 'listening' ||
      presenterPosture === 'paused' ||
      presenterPosture === 'listening'
    ) {
      this.beatTimer = 0;
      this.lowAmpPauseTimer = 0;
      this.wasSpeaking = isSpeaking;
      this.currentIntensity = THREE.MathUtils.damp(this.currentIntensity, 0, 14, dt);
      this.currentHold = THREE.MathUtils.damp(this.currentHold, 0, 14, dt);
      return {
        beatIntensity: this.currentIntensity,
        emphasisHold: this.currentHold,
        activeSide: 'center',
        style: 'neutral',
        behaviorContext: 'listening',
        cueNonce: cue.cueNonce,
        recommendedGesture: 'listen_attentive',
        isSpeechPaused: false,
      };
    }

    // Track natural intra-speech vocal pauses so gestures hold gently instead of pumping or resetting
    if (isSpeaking && speechAmplitude < 0.045) {
      this.lowAmpPauseTimer += dt;
    } else {
      this.lowAmpPauseTimer = 0;
    }
    const isSpeechPaused =
      isPausedForReading || (isSpeaking && this.lowAmpPauseTimer > 0.24);

    const allowCompanionCue =
      mode === 'companion' &&
      isSpeaking &&
      (cue.gestureStyle !== 'neutral' || Boolean(cue.recommendedGesture));

    if (mode !== 'intelligence' && !allowCompanionCue) {
      this.beatTimer = 0;
      this.wasSpeaking = isSpeaking;
      this.currentIntensity = THREE.MathUtils.damp(this.currentIntensity, 0, 10, dt);
      this.currentHold = THREE.MathUtils.damp(this.currentHold, 0, 10, dt);
      return {
        beatIntensity: this.currentIntensity,
        emphasisHold: this.currentHold,
        activeSide: 'center',
        style: cue.gestureStyle === 'thinking' ? 'thinking' : 'neutral',
        behaviorContext: cue.behaviorContext,
        cueNonce: cue.cueNonce,
        recommendedGesture: cue.recommendedGesture,
        isSpeechPaused,
      };
    }

    const startedSpeaking = isSpeaking && !this.wasSpeaking;
    this.wasSpeaking = isSpeaking;

    if (
      !reducedMotion &&
      (cue.cueNonce !== this.lastCueNonce || startedSpeaking) &&
      (isSpeaking || presenterPosture === 'presenting')
    ) {
      this.lastCueNonce = cue.cueNonce;
      this.beatDuration =
        cue.recommendedGesture === 'compare_alternating'
          ? 2.8
          : cue.gestureStyle === 'emphasize'
          ? 1.9
          : cue.gestureStyle === 'compare_split'
          ? 2.1
          : cue.gestureStyle === 'greeting'
          ? 1.85
          : 1.65;
      this.beatTimer = this.beatDuration;
    }

    let targetBeat = 0;
    let targetHold = 0;
    if (this.beatTimer > 0) {
      const stepDt = isSpeechPaused ? dt * 0.15 : dt;
      this.beatTimer = Math.max(0, this.beatTimer - stepDt);
      const progress = 1 - this.beatTimer / this.beatDuration;
      if (cue.emphasisDetected || cue.gestureStyle === 'emphasize') {
        const shape =
          progress < 0.25
            ? Math.sin((progress / 0.25) * (Math.PI / 2))
            : progress < 0.65
            ? 1.0
            : Math.cos(((progress - 0.65) / 0.35) * (Math.PI / 2));
        targetBeat = shape * (0.74 + speechAmplitude * 0.26);
        targetHold = shape;
      } else {
        targetBeat =
          Math.sin(Math.pow(progress, 0.72) * Math.PI) * (0.68 + speechAmplitude * 0.32);
      }
      if (isSpeechPaused) {
        targetBeat *= 0.85;
      }
    } else if (isSpeaking && !reducedMotion && mode === 'intelligence') {
      targetBeat = isSpeechPaused ? 0.1 : 0.16 + speechAmplitude * 0.12;
    }

    this.currentIntensity = THREE.MathUtils.damp(
      this.currentIntensity,
      THREE.MathUtils.clamp(targetBeat, 0, 1),
      reducedMotion ? 16 : 6.8,
      dt
    );
    this.currentHold = THREE.MathUtils.damp(
      this.currentHold,
      THREE.MathUtils.clamp(targetHold, 0, 1),
      reducedMotion ? 16 : 8,
      dt
    );

    return {
      beatIntensity: this.currentIntensity,
      emphasisHold: this.currentHold,
      activeSide: cue.side,
      style: cue.gestureStyle,
      behaviorContext: cue.behaviorContext,
      cueNonce: cue.cueNonce,
      recommendedGesture: cue.recommendedGesture,
      isSpeechPaused,
    };
  }
}
