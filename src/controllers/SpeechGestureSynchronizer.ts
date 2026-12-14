import * as THREE from 'three';
import { CommunicationState, PresentationMode } from '../types';
import { PresentationCue, RobotBehaviorContext } from './PresentationAwarenessController';

export interface GestureEnvelope {
  beatIntensity: number; // 0..1 smooth emphasis envelope returning cleanly to rest
  emphasisHold: number; // 0..1 sustained hold plateau for key explanatory takeaways
  activeSide: 'left' | 'right' | 'center';
  style: PresentationCue['gestureStyle'];
  behaviorContext: RobotBehaviorContext;
}

export interface SpeechGestureInput {
  dt: number;
  mode: PresentationMode;
  faceState: CommunicationState;
  isSpeaking: boolean;
  speechAmplitude: number;
  presenterPosture: 'neutral' | 'presenting' | 'listening' | 'paused';
  cue: PresentationCue;
  reducedMotion: boolean;
}

/**
 * Synchronizes presenter gesture beats with meaningful spoken transitions and
 * visual focus shifts, decaying back to a natural neutral pose between beats
 * instead of looping mechanically.
 */
export class SpeechGestureSynchronizer {
  private lastCueNonce = -1;
  private beatTimer = 0;
  private beatDuration = 1.65;
  private currentIntensity = 0;
  private currentHold = 0;
  private wasSpeaking = false;

  update(input: SpeechGestureInput): GestureEnvelope {
    const {
      dt,
      mode,
      faceState,
      isSpeaking,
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
      this.wasSpeaking = isSpeaking;
      this.currentIntensity = THREE.MathUtils.damp(this.currentIntensity, 0, 14, dt);
      this.currentHold = THREE.MathUtils.damp(this.currentHold, 0, 14, dt);
      return {
        beatIntensity: this.currentIntensity,
        emphasisHold: this.currentHold,
        activeSide: 'center',
        style: 'neutral',
        behaviorContext: 'listening',
      };
    }

    const allowCompanionCue =
      mode === 'companion' &&
      isSpeaking &&
      (cue.gestureStyle === 'greeting' || cue.gestureStyle === 'emphasize');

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
      };
    }

    // Trigger a single composed gesture beat when speech starts or a new semantic cue fires
    const startedSpeaking = isSpeaking && !this.wasSpeaking;
    this.wasSpeaking = isSpeaking;

    if (
      !reducedMotion &&
      (cue.cueNonce !== this.lastCueNonce || startedSpeaking) &&
      (isSpeaking || presenterPosture === 'presenting')
    ) {
      this.lastCueNonce = cue.cueNonce;
      this.beatDuration =
        cue.gestureStyle === 'emphasize'
          ? 1.9
          : cue.gestureStyle === 'compare_split'
          ? 1.8
          : cue.gestureStyle === 'greeting'
          ? 1.45
          : 1.6;
      this.beatTimer = this.beatDuration;
    }

    let targetBeat = 0;
    let targetHold = 0;
    if (this.beatTimer > 0) {
      this.beatTimer = Math.max(0, this.beatTimer - dt);
      const progress = 1 - this.beatTimer / this.beatDuration;
      if (cue.emphasisDetected || cue.gestureStyle === 'emphasize') {
        // Quick rise -> composed hold plateau during key insight -> smooth release
        const shape =
          progress < 0.25
            ? Math.sin((progress / 0.25) * (Math.PI / 2))
            : progress < 0.65
            ? 1.0
            : Math.cos(((progress - 0.65) / 0.35) * (Math.PI / 2));
        targetBeat = shape * (0.74 + speechAmplitude * 0.26);
        targetHold = shape;
      } else {
        // Smooth bell curve: crisp lift in first 30%, graceful settle back to rest
        targetBeat =
          Math.sin(Math.pow(progress, 0.72) * Math.PI) * (0.68 + speechAmplitude * 0.32);
      }
    } else if (isSpeaking && !reducedMotion && mode === 'intelligence') {
      // Gentle poised open stance while speaking after the main gesture settles
      targetBeat = 0.16 + speechAmplitude * 0.12;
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
    };
  }
}
