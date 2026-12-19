import * as THREE from 'three';
import {
  CommunicationState,
  ExpressionBlend,
  PresentationFocusTarget,
  PresentationMode,
  ResearchPhase,
} from '../types';
import {
  BODY_GESTURE_DEFINITIONS,
  BodyChannel,
  BodyGestureId,
  BodyPoseFrame,
  evaluateGesturePose,
  evaluatePoseTemplate,
  GestureEvaluationParams,
  GesturePriority,
  PoseTemplateId,
} from './BodyGestureLibrary';
import { GestureEnvelope } from './SpeechGestureSynchronizer';

export type BodyControllerPhase =
  | 'idle'
  | 'anticipating'
  | 'active'
  | 'paused_hold'
  | 'recovering'
  | 'interrupted';

export interface GestureTriggerOptions {
  side?: 'left' | 'right';
  priority?: number;
  force?: boolean;
  durationScale?: number;
  intensityScale?: number;
}

export interface BodyLanguageUpdateInput {
  dt: number;
  elapsed: number;
  mode: PresentationMode;
  researchPhase: ResearchPhase;
  faceState: CommunicationState;
  expressionBlend?: ExpressionBlend;
  poseTemplate?: PoseTemplateId;
  isSpeaking: boolean;
  isSpeechPaused?: boolean;
  acknowledgmentNonce: number;
  presenterPosture: 'neutral' | 'presenting' | 'listening' | 'paused';
  focus: PresentationFocusTarget;
  envelope: GestureEnvelope;
  recommendedGesture?: BodyGestureId | null;
  targetWorldPos: THREE.Vector3;
  secondaryTargetWorldPos?: THREE.Vector3 | null;
  hasActive3DSelection: boolean;
  isComparingObjects: boolean;
  reducedMotion: boolean;
  animationIntensity?: number;
  idleIntensity?: number;
  presenterGestureIntensity?: number;
  presenterGesturesEnabled?: boolean;
}

export interface BodyLanguageSnapshot {
  phase: BodyControllerPhase;
  activeGestures: BodyGestureId[];
  pose: BodyPoseFrame;
  breathLift: number;
  dampLambda: number;
  fingerDamp: number;
}

interface GestureTrack {
  active: boolean;
  id: BodyGestureId;
  priority: number;
  channels: readonly BodyChannel[];
  elapsed: number;
  duration: number;
  side: 'left' | 'right';
  variation: number;
  intensityScale: number;
  blendWeight: number;
  cancelling: boolean;
  holdThroughSpeechPause: boolean;
}

const MAX_TRACKS = 5;

function createEmptyTrack(): GestureTrack {
  return {
    active: false,
    id: 'relaxed_idle',
    priority: GesturePriority.IDLE,
    channels: BODY_GESTURE_DEFINITIONS.relaxed_idle.channels,
    elapsed: 0,
    duration: 1,
    side: 'right',
    variation: 0,
    intensityScale: 1,
    blendWeight: 0,
    cancelling: false,
    holdThroughSpeechPause: false,
  };
}

function createZeroPose(): BodyPoseFrame {
  const pose: BodyPoseFrame = {
    torsoY: 0,
    torsoPitch: 0,
    torsoYaw: 0,
    torsoRoll: 0,
    bodyBounceY: 0,
    leftLegPitch: 0,
    rightLegPitch: 0,
    leftShoulderX: 0,
    leftShoulderY: 0,
    leftShoulderZ: 0,
    leftElbowX: 0,
    leftElbowZ: 0,
    leftWristX: 0,
    leftWristY: 0,
    leftWristZ: 0,
    rightShoulderX: 0,
    rightShoulderY: 0,
    rightShoulderZ: 0,
    rightElbowX: 0,
    rightElbowZ: 0,
    rightWristX: 0,
    rightWristY: 0,
    rightWristZ: 0,
    fingers: {
      leftThumbX: 0,
      leftThumbZ: 0,
      leftIndexX: 0,
      leftIndexZ: 0,
      leftFingersX: 0,
      leftFingersZ: 0,
      rightThumbX: 0,
      rightThumbZ: 0,
      rightIndexX: 0,
      rightIndexZ: 0,
      rightFingersX: 0,
      rightFingersZ: 0,
    },
    headYawOffset: 0,
    headPitchOffset: 0,
    headRollOffset: 0,
    headNodOffset: 0,
    pupilOffsetX: 0,
    pupilOffsetY: 0,
    glanceSide: 'center',
    activeHandSide: 'none',
    tetherCapable: false,
  };
  return evaluatePoseTemplate('upright_warm', 1, pose);
}

function channelsOverlap(
  a: readonly BodyChannel[],
  b: readonly BodyChannel[]
): boolean {
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) {
      if (a[i] === b[j]) return true;
    }
  }
  return false;
}

function hasChannel(
  channels: readonly BodyChannel[],
  target: BodyChannel
): boolean {
  for (let i = 0; i < channels.length; i++) {
    if (channels[i] === target) return true;
  }
  return false;
}

/**
 * Reusable, conflict-free 3D gesture & body-language orchestrator.
 * Manages priority-ranked gesture tracks across non-overlapping bone channels
 * (`torso`, `leftArm`, `rightArm`, `head`, `legs`), supports 4-phase organic timing,
 * speech pauses, clean interruption cancellation, and natural idle recovery.
 * Zero per-frame heap allocations.
 */
export class BodyLanguageController {
  private tracks: GestureTrack[] = Array.from({ length: MAX_TRACKS }, () =>
    createEmptyTrack()
  );
  private neutralPose = createZeroPose();
  private composedPose = createZeroPose();
  private trackPoseScratch = createZeroPose();
  private dirVec = new THREE.Vector3();
  private activeGestureNames: BodyGestureId[] = [];

  private lastPlayedAt: Partial<Record<BodyGestureId, number>> = {};
  private recentConversationalGestures: BodyGestureId[] = [];
  private variationSeed = 0;
  private lastAckNonce = -1;
  private lastCueNonce = -1;
  private lastSpeechActive = false;
  private lastFaceState: CommunicationState = 'idle';
  private lastEmotion: string = 'neutral';
  private interruptedFlag = false;
  private nextListenNodAt = 3.2;
  private nextListenTiltAt = 4.6;
  private listenTiltDone = false;
  private lastSemanticGesture: BodyGestureId | null = null;
  private alternateHandFlag = false;
  private activePoseTemplate: PoseTemplateId = 'upright_warm';

  private evalParamsScratch: GestureEvaluationParams = {
    progress: 0,
    elapsedInGesture: 0,
    side: 'right',
    targetElev: 0,
    targetSpread: 0.28,
    targetYaw: 0,
    secondaryTargetYaw: 0,
    intensity: 1,
    variation: 0,
    isSpeaking: false,
    isSpeechPaused: false,
  };

  private snapshot: BodyLanguageSnapshot = {
    phase: 'idle',
    activeGestures: this.activeGestureNames,
    pose: this.composedPose,
    breathLift: 0,
    dampLambda: 7.5,
    fingerDamp: 10,
  };

  /**
   * Triggers a named gesture on its bone channels while enforcing priority & channel
   * conflict resolution. Returns true if accepted, false if blocked by cooldown or
   * a higher-priority active track occupying an overlapping bone channel.
   */
  triggerGesture(
    gestureId: BodyGestureId,
    elapsedNow: number,
    options: GestureTriggerOptions = {}
  ): boolean {
    if (gestureId === 'relaxed_idle') {
      this.cancelAllNonListening();
      return true;
    }

    const def = BODY_GESTURE_DEFINITIONS[gestureId];
    if (!def) return false;

    const effectivePriority = options.priority ?? def.priority;
    const force = Boolean(options.force);

    // Prevent rapid robotic repeats of identical gestures unless forced
    const prevAt = this.lastPlayedAt[gestureId];
    if (!force && prevAt !== undefined && elapsedNow - prevAt < def.cooldown) {
      return false;
    }

    // Channel conflict check across active non-cancelling tracks
    for (let i = 0; i < MAX_TRACKS; i++) {
      const tr = this.tracks[i];
      if (!tr.active || tr.cancelling) continue;
      if (tr.id === gestureId && !force) {
        return false;
      }
      if (channelsOverlap(tr.channels, def.channels)) {
        if (!force && effectivePriority < tr.priority) {
          return false;
        }
      }
    }

    // Yield / smoothly cancel lower-or-equal priority conflicting tracks
    for (let i = 0; i < MAX_TRACKS; i++) {
      const tr = this.tracks[i];
      if (!tr.active) continue;
      if (channelsOverlap(tr.channels, def.channels)) {
        tr.cancelling = true;
      }
    }

    // Find a free slot or recycle the weakest cancelling track
    let slot: GestureTrack | null = null;
    for (let i = 0; i < MAX_TRACKS; i++) {
      if (!this.tracks[i].active) {
        slot = this.tracks[i];
        break;
      }
    }
    if (!slot) {
      let weakestIdx = 0;
      for (let i = 1; i < MAX_TRACKS; i++) {
        const cur = this.tracks[i];
        const best = this.tracks[weakestIdx];
        if (
          (cur.cancelling && !best.cancelling) ||
          cur.priority < best.priority
        ) {
          weakestIdx = i;
        }
      }
      slot = this.tracks[weakestIdx];
    }

    this.variationSeed = (this.variationSeed * 1664525 + 1013904223) >>> 0;
    const normRand = (this.variationSeed % 2000) / 1000 - 1; // deterministic [-1, 1)

    const side =
      options.side ??
      (gestureId === 'open_palm_explain' || gestureId === 'one_hand_emphasis'
        ? ((this.alternateHandFlag = !this.alternateHandFlag) ? 'right' : 'left')
        : 'right');

    const durationScale =
      (options.durationScale ?? 1) * (1 + normRand * 0.06);

    slot.active = true;
    slot.id = gestureId;
    slot.priority = effectivePriority;
    slot.channels = def.channels;
    slot.elapsed = 0;
    slot.duration = Math.max(0.4, def.baseDuration * durationScale);
    slot.side = side;
    slot.variation = normRand;
    slot.intensityScale = options.intensityScale ?? 1;
    slot.blendWeight = 0.001;
    slot.cancelling = false;
    slot.holdThroughSpeechPause = def.holdThroughSpeechPause;

    this.lastPlayedAt[gestureId] = elapsedNow;
    if (def.category === 'conversational') {
      this.recentConversationalGestures.push(gestureId);
      if (this.recentConversationalGestures.length > 4) {
        this.recentConversationalGestures.shift();
      }
    }
    this.interruptedFlag = false;
    return true;
  }

  private pickVariedConversationalGesture(preferred: BodyGestureId): BodyGestureId {
    const pool: BodyGestureId[] = [
      'open_palm_explain',
      'one_hand_emphasis',
      'both_hands_explain',
      'subtle_torso_shift',
      'gentle_nod',
    ];
    const recent1 = this.recentConversationalGestures[this.recentConversationalGestures.length - 1];
    const recent2 = this.recentConversationalGestures[this.recentConversationalGestures.length - 2];
    if (preferred !== recent1) return preferred;
    for (let i = 0; i < pool.length; i++) {
      const candidate = pool[i];
      if (candidate !== recent1 && candidate !== recent2) {
        return candidate;
      }
    }
    return preferred === 'open_palm_explain' ? 'both_hands_explain' : 'open_palm_explain';
  }

  /**
   * Cancels active gestures safely on user interruption without snapping or restarting,
   * and transitions cleanly into attentive listening posture.
   */
  interrupt(elapsedNow: number): void {
    this.cancelAllNonListening();
    this.interruptedFlag = true;
    this.triggerGesture('listen_attentive', elapsedNow, {
      priority: GesturePriority.INTERRUPTION_LISTENING,
      force: true,
    });
  }

  cancelAllNonListening(): void {
    for (let i = 0; i < MAX_TRACKS; i++) {
      const tr = this.tracks[i];
      if (!tr.active) continue;
      if (BODY_GESTURE_DEFINITIONS[tr.id].category !== 'listening') {
        tr.cancelling = true;
      }
    }
  }

  cancelGesture(gestureId: BodyGestureId): void {
    for (let i = 0; i < MAX_TRACKS; i++) {
      const tr = this.tracks[i];
      if (tr.active && tr.id === gestureId) {
        tr.cancelling = true;
      }
    }
  }

  hasActiveTrack(gestureId: BodyGestureId): boolean {
    for (let i = 0; i < MAX_TRACKS; i++) {
      const tr = this.tracks[i];
      if (tr.active && !tr.cancelling && tr.id === gestureId) {
        return true;
      }
    }
    return false;
  }

  private resolveContextualGesture(
    input: BodyLanguageUpdateInput
  ): BodyGestureId | null {
    const {
      mode,
      researchPhase,
      faceState,
      isSpeaking,
      presenterPosture,
      focus,
      envelope,
      recommendedGesture,
      hasActive3DSelection,
      isComparingObjects,
      presenterGesturesEnabled = true,
    } = input;

    if (
      faceState === 'listening' ||
      presenterPosture === 'listening' ||
      presenterPosture === 'paused'
    ) {
      return null;
    }

    if (recommendedGesture && BODY_GESTURE_DEFINITIONS[recommendedGesture]) {
      if (BODY_GESTURE_DEFINITIONS[recommendedGesture].category === 'conversational') {
        return this.pickVariedConversationalGesture(recommendedGesture);
      }
      return recommendedGesture;
    }

    if (envelope.style === 'greeting' && isSpeaking) {
      return 'wave_hello';
    }

    if (faceState === 'thinking' && mode === 'companion' && researchPhase === 'idle') {
      return 'thoughtful_head';
    }

    if (envelope.style === 'emphasize' && envelope.beatIntensity > 0.12 && isSpeaking) {
      return mode === 'intelligence' ? 'emphasize_number' : this.pickVariedConversationalGesture('one_hand_emphasis');
    }

    if (mode === 'companion' && (researchPhase === 'idle' || researchPhase === 'followup')) {
      if (isSpeaking && envelope.beatIntensity > 0.28) {
        return this.pickVariedConversationalGesture('open_palm_explain');
      }
      return null;
    }

    if (mode === 'intelligence' && !presenterGesturesEnabled) {
      return null;
    }

    if (isComparingObjects || envelope.style === 'compare_split' || focus.gestureIntent === 'connect') {
      return 'compare_alternating';
    }
    if (researchPhase === 'understanding') {
      return 'welcome_arm';
    }
    if (researchPhase === 'analysis') {
      return 'compare_alternating';
    }
    if (hasActive3DSelection || focus.gestureIntent === 'point' || envelope.style === 'data_indicate') {
      return 'point_target';
    }
    if (researchPhase === 'investigation' || focus.gestureIntent === 'examine') {
      return 'introduce_chart';
    }
    if (isSpeaking || presenterPosture === 'presenting') {
      return this.pickVariedConversationalGesture('open_palm_explain');
    }
    return null;
  }

  private resolveTargetKinematics(
    targetWorldPos: THREE.Vector3,
    secondaryTargetWorldPos: THREE.Vector3 | null | undefined,
    preferredSide: 'left' | 'right' | 'center'
  ): {
    side: 'left' | 'right';
    elev: number;
    spread: number;
    yaw: number;
    secondaryYaw: number;
  } {
    const side: 'left' | 'right' =
      targetWorldPos.x < -0.08
        ? 'left'
        : targetWorldPos.x > 0.08
        ? 'right'
        : preferredSide === 'left'
        ? 'left'
        : 'right';

    const shoulderOriginX = side === 'left' ? -0.226 : 0.226;
    this.dirVec
      .set(
        targetWorldPos.x - shoulderOriginX,
        targetWorldPos.y - 0.728,
        targetWorldPos.z - 0.006
      )
      .normalize();

    const elev = THREE.MathUtils.clamp(this.dirVec.y * 0.58, -0.22, 0.52);
    const spread = THREE.MathUtils.clamp(Math.abs(this.dirVec.x) * 0.44, 0.16, 0.46);
    const yaw = THREE.MathUtils.clamp(
      Math.atan2(targetWorldPos.x, Math.max(0.65, 1.3 + targetWorldPos.z)) * 0.34,
      -0.26,
      0.26
    );
    const secondaryYaw = secondaryTargetWorldPos
      ? THREE.MathUtils.clamp(
          Math.atan2(
            secondaryTargetWorldPos.x,
            Math.max(0.65, 1.3 + secondaryTargetWorldPos.z)
          ) * 0.34,
          -0.26,
          0.26
        )
      : -yaw;

    return { side, elev, spread, yaw, secondaryYaw };
  }

  update(input: BodyLanguageUpdateInput): BodyLanguageSnapshot {
    const {
      dt,
      elapsed,
      mode,
      researchPhase,
      faceState,
      expressionBlend,
      isSpeaking,
      isSpeechPaused = false,
      acknowledgmentNonce,
      presenterPosture,
      focus,
      envelope,
      targetWorldPos,
      secondaryTargetWorldPos,
      reducedMotion,
      animationIntensity = 0.7,
      idleIntensity = 0.6,
      presenterGestureIntensity = 0.74,
      presenterGesturesEnabled = true,
    } = input;

    const animScale = reducedMotion
      ? 0.35
      : 0.45 + THREE.MathUtils.clamp(animationIntensity, 0.1, 1) * 0.75;
    const idleScale = reducedMotion
      ? 0
      : THREE.MathUtils.clamp(idleIntensity, 0, 1) * 1.4;
    const presenterScale =
      mode === 'intelligence'
        ? presenterGesturesEnabled
          ? 0.45 + THREE.MathUtils.clamp(presenterGestureIntensity, 0.1, 1) * 0.75
          : 0.28
        : animScale;

    const baseIntensity =
      mode === 'intelligence' ? presenterScale : animScale;

    const targetKin = this.resolveTargetKinematics(
      targetWorldPos,
      secondaryTargetWorldPos,
      focus.side === 'left' || envelope.activeSide === 'left' ? 'left' : 'right'
    );

    // ------------------------------------------------------------------
    // 1. State transition triggers (listening / interruption / ack / speech)
    // ------------------------------------------------------------------
    const enteredListening =
      faceState === 'listening' && this.lastFaceState !== 'listening';
    const exitedListening =
      faceState !== 'listening' && this.lastFaceState === 'listening';

    if (enteredListening) {
      this.interrupt(elapsed);
      this.nextListenNodAt = elapsed + 2.4;
      this.nextListenTiltAt = elapsed + 3.6;
      this.listenTiltDone = false;
    } else if (exitedListening) {
      this.cancelGesture('listen_attentive');
      this.triggerGesture('listen_return_eye_contact', elapsed, {
        priority: GesturePriority.INTERRUPTION_LISTENING + 2,
        force: true,
      });
    }

    if (presenterPosture === 'paused') {
      this.cancelAllNonListening();
    }

    if (faceState === 'listening' && !reducedMotion) {
      // Attentive posture stays quietly engaged without constant nodding
      if (!this.hasActiveTrack('listen_attentive')) {
        this.triggerGesture('listen_attentive', elapsed, {
          priority: GesturePriority.INTERRUPTION_LISTENING,
          force: true,
        });
      }
      if (elapsed >= this.nextListenNodAt) {
        this.triggerGesture('listen_nod', elapsed, {
          priority: GesturePriority.INTERRUPTION_LISTENING + 1,
        });
        this.nextListenNodAt = elapsed + 3.6 + ((this.variationSeed % 100) / 100) * 2.2;
      }
      if (!this.listenTiltDone && elapsed >= this.nextListenTiltAt) {
        this.triggerGesture('listen_head_tilt', elapsed, {
          priority: GesturePriority.LISTENING_AMBIENT + 6,
        });
        this.listenTiltDone = true;
      }
    }

    // Explicit acknowledgment pulse
    if (acknowledgmentNonce !== this.lastAckNonce) {
      const hadAckBefore = this.lastAckNonce !== -1;
      this.lastAckNonce = acknowledgmentNonce;
      if (hadAckBefore && !reducedMotion) {
        this.triggerGesture('acknowledgment_nod', elapsed, {
          priority: GesturePriority.EMOTIONAL + 5,
          force: true,
        });
      }
    }

    // Emotional reactions when primary emotion shifts meaningfully
    const emotion = expressionBlend?.primary || 'neutral';
    if (
      emotion !== this.lastEmotion &&
      faceState !== 'listening' &&
      !reducedMotion
    ) {
      this.lastEmotion = emotion;
      if (emotion === 'excited' || emotion === 'laughing') {
        this.triggerGesture('excited_bounce', elapsed);
      } else if (emotion === 'curious' || emotion === 'confused') {
        this.triggerGesture('curious_tilt', elapsed);
      } else if (emotion === 'surprised' || emotion === 'shocked') {
        this.triggerGesture('surprised_recoil', elapsed);
      } else if (emotion === 'happy' || emotion === 'amused') {
        if (emotion === 'happy') {
          this.triggerGesture('subtle_celebrate', elapsed);
        }
      } else if (emotion === 'concerned' || emotion === 'sad') {
        this.triggerGesture('reassuring_open_hand', elapsed);
      }
    } else if (emotion !== this.lastEmotion) {
      this.lastEmotion = emotion;
    }

    // Conversational / Presenter cues driven by speech sentences & 3D stage focus
    const semanticGesture = this.resolveContextualGesture(input);
    const cueNonceVal = envelope.cueNonce ?? -1;
    const cueChanged = cueNonceVal !== this.lastCueNonce;
    const semanticChanged =
      semanticGesture !== null && semanticGesture !== this.lastSemanticGesture;
    const startedSpeaking = isSpeaking && !this.lastSpeechActive;
    const endedSpeaking = !isSpeaking && this.lastSpeechActive;

    if (cueChanged) {
      this.lastCueNonce = cueNonceVal;
    }
    this.lastSpeechActive = isSpeaking;
    this.lastFaceState = faceState;

    if (
      semanticGesture &&
      faceState !== 'listening' &&
      presenterPosture !== 'paused' &&
      !reducedMotion &&
      (cueChanged || semanticChanged || startedSpeaking)
    ) {
      const triggered = this.triggerGesture(semanticGesture, elapsed, {
        side: targetKin.side,
      });
      if (triggered) {
        this.lastSemanticGesture = semanticGesture;
      }
    } else if (endedSpeaking && faceState === 'idle') {
      // Finish active speech gracefully rather than lingering mid-air
      for (let i = 0; i < MAX_TRACKS; i++) {
        const tr = this.tracks[i];
        if (
          tr.active &&
          BODY_GESTURE_DEFINITIONS[tr.id].category !== 'friendly'
        ) {
          tr.cancelling = true;
        }
      }
      this.lastSemanticGesture = null;
    }

    // ------------------------------------------------------------------
    // 2. Advance active gesture tracks & resolve multi-channel composition
    // ------------------------------------------------------------------
    const defaultTemplate: PoseTemplateId =
      faceState === 'listening'
        ? 'attentive_listen'
        : emotion === 'concerned' || emotion === 'sad'
        ? 'gentle_empathy'
        : emotion === 'excited' || emotion === 'laughing'
        ? 'enthusiastic_lift'
        : faceState === 'thinking' || emotion === 'thinking'
        ? 'thoughtful_poise'
        : emotion === 'curious' || emotion === 'confused'
        ? 'curious_lean'
        : mode === 'intelligence'
        ? 'presenter_ready'
        : 'upright_warm';
    this.activePoseTemplate = input.poseTemplate || defaultTemplate;
    evaluatePoseTemplate(this.activePoseTemplate, animScale, this.composedPose);
    this.activeGestureNames.length = 0;

    let anyAnticipating = false;
    let anyActive = false;
    let anyPausedHold = false;
    let anyRecovering = false;

    const params = this.evalParamsScratch;
    params.targetElev = targetKin.elev;
    params.targetSpread = targetKin.spread;
    params.targetYaw = targetKin.yaw;
    params.secondaryTargetYaw = targetKin.secondaryYaw;
    params.intensity = baseIntensity;
    params.isSpeaking = isSpeaking;
    params.isSpeechPaused = isSpeechPaused;

    for (let i = 0; i < MAX_TRACKS; i++) {
      const tr = this.tracks[i];
      if (!tr.active) continue;

      const def = BODY_GESTURE_DEFINITIONS[tr.id];
      const progressRaw = tr.elapsed / tr.duration;
      const inHold =
        progressRaw >= def.anticipationFrac + def.strokeFrac &&
        progressRaw < def.anticipationFrac + def.strokeFrac + def.holdFrac;

      // Speech pause softens progression cleanly while holding explanatory pose
      const timeStep =
        isSpeechPaused && tr.holdThroughSpeechPause && inHold && !tr.cancelling
          ? dt * 0.12
          : dt;
      tr.elapsed += timeStep;

      if (tr.cancelling) {
        tr.blendWeight = Math.max(0, tr.blendWeight - dt * 5.6);
        anyRecovering = true;
        if (tr.blendWeight <= 0.002) {
          tr.active = false;
          continue;
        }
      } else {
        tr.blendWeight = Math.min(1, tr.blendWeight + dt * 7.5);
      }

      // Listen attentive holds calmly while listening continues
      let progress = THREE.MathUtils.clamp(tr.elapsed / tr.duration, 0, 1);
      if (tr.id === 'listen_attentive' && faceState === 'listening' && !tr.cancelling) {
        progress = Math.min(0.6, progress);
      } else if (tr.elapsed >= tr.duration && !tr.cancelling) {
        tr.active = false;
        continue;
      }

      params.progress = progress;
      params.elapsedInGesture = tr.elapsed;
      params.side = tr.side;
      params.variation = tr.variation;
      params.intensity = baseIntensity * tr.intensityScale;

      evaluateGesturePose(tr.id, params, this.trackPoseScratch);

      const w = tr.blendWeight;
      const p = this.composedPose;
      const src = this.trackPoseScratch;

      if (progress < def.anticipationFrac) anyAnticipating = true;
      else if (inHold && isSpeechPaused && tr.holdThroughSpeechPause) anyPausedHold = true;
      else if (progress >= def.anticipationFrac + def.strokeFrac + def.holdFrac) anyRecovering = true;
      else anyActive = true;

      if (!tr.cancelling) {
        this.activeGestureNames.push(tr.id);
      }

      if (hasChannel(tr.channels, 'torso')) {
        p.torsoY = THREE.MathUtils.lerp(p.torsoY, src.torsoY, w);
        p.torsoPitch = THREE.MathUtils.lerp(p.torsoPitch, src.torsoPitch, w);
        p.torsoYaw = THREE.MathUtils.lerp(p.torsoYaw, src.torsoYaw, w);
        p.torsoRoll = THREE.MathUtils.lerp(p.torsoRoll, src.torsoRoll, w);
        p.bodyBounceY = THREE.MathUtils.lerp(p.bodyBounceY, src.bodyBounceY, w);
      }
      if (hasChannel(tr.channels, 'legs')) {
        p.leftLegPitch = THREE.MathUtils.lerp(p.leftLegPitch, src.leftLegPitch, w);
        p.rightLegPitch = THREE.MathUtils.lerp(p.rightLegPitch, src.rightLegPitch, w);
        p.bodyBounceY = Math.max(p.bodyBounceY, src.bodyBounceY * w);
      }
      if (hasChannel(tr.channels, 'leftArm')) {
        p.leftShoulderX = THREE.MathUtils.lerp(p.leftShoulderX, src.leftShoulderX, w);
        p.leftShoulderY = THREE.MathUtils.lerp(p.leftShoulderY, src.leftShoulderY, w);
        p.leftShoulderZ = THREE.MathUtils.lerp(p.leftShoulderZ, src.leftShoulderZ, w);
        p.leftElbowX = THREE.MathUtils.lerp(p.leftElbowX, src.leftElbowX, w);
        p.leftElbowZ = THREE.MathUtils.lerp(p.leftElbowZ, src.leftElbowZ, w);
        p.leftWristX = THREE.MathUtils.lerp(p.leftWristX, src.leftWristX, w);
        p.leftWristY = THREE.MathUtils.lerp(p.leftWristY, src.leftWristY, w);
        p.leftWristZ = THREE.MathUtils.lerp(p.leftWristZ, src.leftWristZ, w);
        p.fingers.leftThumbX = THREE.MathUtils.lerp(p.fingers.leftThumbX, src.fingers.leftThumbX, w);
        p.fingers.leftThumbZ = THREE.MathUtils.lerp(p.fingers.leftThumbZ, src.fingers.leftThumbZ, w);
        p.fingers.leftIndexX = THREE.MathUtils.lerp(p.fingers.leftIndexX, src.fingers.leftIndexX, w);
        p.fingers.leftIndexZ = THREE.MathUtils.lerp(p.fingers.leftIndexZ, src.fingers.leftIndexZ, w);
        p.fingers.leftFingersX = THREE.MathUtils.lerp(p.fingers.leftFingersX, src.fingers.leftFingersX, w);
        p.fingers.leftFingersZ = THREE.MathUtils.lerp(p.fingers.leftFingersZ, src.fingers.leftFingersZ, w);
      }
      if (hasChannel(tr.channels, 'rightArm')) {
        p.rightShoulderX = THREE.MathUtils.lerp(p.rightShoulderX, src.rightShoulderX, w);
        p.rightShoulderY = THREE.MathUtils.lerp(p.rightShoulderY, src.rightShoulderY, w);
        p.rightShoulderZ = THREE.MathUtils.lerp(p.rightShoulderZ, src.rightShoulderZ, w);
        p.rightElbowX = THREE.MathUtils.lerp(p.rightElbowX, src.rightElbowX, w);
        p.rightElbowZ = THREE.MathUtils.lerp(p.rightElbowZ, src.rightElbowZ, w);
        p.rightWristX = THREE.MathUtils.lerp(p.rightWristX, src.rightWristX, w);
        p.rightWristY = THREE.MathUtils.lerp(p.rightWristY, src.rightWristY, w);
        p.rightWristZ = THREE.MathUtils.lerp(p.rightWristZ, src.rightWristZ, w);
        p.fingers.rightThumbX = THREE.MathUtils.lerp(p.fingers.rightThumbX, src.fingers.rightThumbX, w);
        p.fingers.rightThumbZ = THREE.MathUtils.lerp(p.fingers.rightThumbZ, src.fingers.rightThumbZ, w);
        p.fingers.rightIndexX = THREE.MathUtils.lerp(p.fingers.rightIndexX, src.fingers.rightIndexX, w);
        p.fingers.rightIndexZ = THREE.MathUtils.lerp(p.fingers.rightIndexZ, src.fingers.rightIndexZ, w);
        p.fingers.rightFingersX = THREE.MathUtils.lerp(p.fingers.rightFingersX, src.fingers.rightFingersX, w);
        p.fingers.rightFingersZ = THREE.MathUtils.lerp(p.fingers.rightFingersZ, src.fingers.rightFingersZ, w);
      }
      if (hasChannel(tr.channels, 'head')) {
        p.headYawOffset += src.headYawOffset * w;
        p.headPitchOffset += src.headPitchOffset * w;
        p.headRollOffset += src.headRollOffset * w;
        p.headNodOffset += src.headNodOffset * w;
        p.pupilOffsetX += src.pupilOffsetX * w;
        p.pupilOffsetY += src.pupilOffsetY * w;
        if (src.glanceSide !== 'center' && w > 0.25) {
          p.glanceSide = src.glanceSide;
        }
      }
      if (src.activeHandSide !== 'none' && w > 0.2) {
        if (
          p.activeHandSide === 'none' ||
          p.activeHandSide === src.activeHandSide
        ) {
          p.activeHandSide = src.activeHandSide;
        } else {
          p.activeHandSide = 'both';
        }
      }
      if (src.tetherCapable && w > 0.25) {
        p.tetherCapable = true;
      }
    }

    // Subtle organic idle chest breathing only (zero restless arm waving during quiet idle)
    const breathPhase = idleScale > 0 ? Math.sin(elapsed * 1.35) : 0;
    const breathLift = breathPhase * 0.0035 * idleScale;
    this.composedPose.leftShoulderZ -= breathPhase * 0.007 * idleScale;
    this.composedPose.rightShoulderZ += breathPhase * 0.007 * idleScale;

    let controllerPhase: BodyControllerPhase = 'idle';
    if (this.interruptedFlag && faceState === 'listening') {
      controllerPhase = 'interrupted';
    } else if (anyPausedHold) {
      controllerPhase = 'paused_hold';
    } else if (anyAnticipating && !anyActive) {
      controllerPhase = 'anticipating';
    } else if (anyActive) {
      controllerPhase = 'active';
    } else if (anyRecovering) {
      controllerPhase = 'recovering';
    }

    this.snapshot.phase = controllerPhase;
    this.snapshot.breathLift = breathLift;
    this.snapshot.dampLambda = reducedMotion
      ? 20
      : faceState === 'listening'
      ? 12.5
      : 7.4;
    this.snapshot.fingerDamp = reducedMotion ? 20 : 10.5;

    return this.snapshot;
  }
}
