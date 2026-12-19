import * as THREE from 'three';
import {
  CommunicationState,
  ExpressionBlend,
  PresentationMode,
  ResearchPhase,
} from '../types';
import { RobotRigHandles } from '../3d/Robot3DModel';
import { resolveBlendedExpressionProfile } from '../engines/FaceExpressionEngine';

export interface GazeTrackingInput {
  dt: number;
  elapsed: number;
  mode: PresentationMode;
  researchPhase?: ResearchPhase;
  faceState: CommunicationState;
  expressionBlend?: ExpressionBlend;
  isSpeaking: boolean;
  acknowledgmentNonce: number;
  pointerNorm: { x: number; y: number };
  pointerActive: boolean;
  lastPointerMoveAt: number;
  contentGlanceSide: 'left' | 'right' | 'center';
  contentGlanceNonce: number;
  selectionGlanceNonce?: number;
  selectionGlanceSide?: 'left' | 'right' | 'center';
  researchGlanceSide?: 'left' | 'right' | 'center';
  emphasisHold?: number;
  reducedMotion: boolean;
  cameraPosition: THREE.Vector3;
  animationIntensity?: number;
  idleIntensity?: number;
  presenterGesturesEnabled?: boolean;
  gestureHeadYaw?: number;
  gestureHeadPitch?: number;
  gestureHeadRoll?: number;
  gestureHeadNod?: number;
  gesturePupilX?: number;
  gesturePupilY?: number;
  gestureGlanceSide?: 'left' | 'right' | 'center';
  moodBlinkScale?: number;
}

export interface GazeSolution {
  targetYaw: number;
  targetPitch: number;
  targetRoll: number;
  pupilX: number;
  pupilY: number;
  eyeScaleY: number;
  blinkFactor: number;
  ackNodOffset: number;
  listeningBrowPulse: number;
  headDamp: number;
  eyeDamp: number;
}

/**
 * Maintains direct, steady eye contact ("Face Lock") with natural living blinks,
 * expression-driven head tilts, subtle listening acknowledgment micro-nods,
 * and purposeful glances toward spatial panels during Intelligence mode.
 */
export class GazeTrackingController {
  private lastAckNonce = 0;
  private ackTimer = 0;
  private nextBlinkAt = 3.1;
  private blinkProgress = 0;
  private isBlinking = false;
  private queuedDoubleBlink = false;

  private lastGlanceNonce = 0;
  private glanceTimer = 0;
  private glanceDir: 'left' | 'right' | 'center' = 'center';

  private lastSelectionGlanceNonce = 0;
  private selectionGlanceTimer = 0;
  private selectionGlanceDir: 'left' | 'right' | 'center' = 'center';

  private lastFaceState: CommunicationState = 'idle';
  private thinkingStartedAt = 0;
  private listeningStartedAt = 0;
  private nextListenNodAt = 1.6;
  private listenNodTimer = 0;
  private eyeWorldProbe = new THREE.Vector3();

  update(
    rig: RobotRigHandles,
    input: GazeTrackingInput
  ): GazeSolution {
    const {
      dt,
      elapsed,
      mode,
      researchPhase = 'idle',
      faceState,
      expressionBlend,
      isSpeaking,
      acknowledgmentNonce,
      pointerNorm,
      pointerActive,
      lastPointerMoveAt,
      contentGlanceSide,
      contentGlanceNonce,
      selectionGlanceNonce = 0,
      selectionGlanceSide = 'center',
      researchGlanceSide = 'center',
      emphasisHold = 0,
      reducedMotion,
      cameraPosition,
      animationIntensity = 0.7,
      idleIntensity = 0.6,
      presenterGesturesEnabled = true,
      gestureHeadYaw = 0,
      gestureHeadPitch = 0,
      gestureHeadRoll = 0,
      gestureHeadNod = 0,
      gesturePupilX = 0,
      gesturePupilY = 0,
      gestureGlanceSide = 'center',
      moodBlinkScale = 1.0,
    } = input;

    const animScale = reducedMotion ? 0.3 : 0.45 + THREE.MathUtils.clamp(animationIntensity, 0.1, 1) * 0.78;
    const idleScale = reducedMotion ? 0 : THREE.MathUtils.clamp(idleIntensity, 0, 1) * 1.4;
    const expr = resolveBlendedExpressionProfile(expressionBlend, faceState);

    // 1. Track state transitions so interruption or listening snaps eye lock immediately to user
    const interruptedOrListening =
      faceState === 'listening' && this.lastFaceState !== 'listening';
    if (interruptedOrListening) {
      this.glanceTimer = 0;
      this.glanceDir = 'center';
      this.selectionGlanceTimer = 0;
      this.selectionGlanceDir = 'center';
      this.listeningStartedAt = elapsed;
      this.nextListenNodAt = elapsed + 1.45 + Math.random() * 0.9;
      this.listenNodTimer = 0;
    }
    if (faceState === 'thinking' && this.lastFaceState !== 'thinking') {
      this.thinkingStartedAt = elapsed;
    }
    this.lastFaceState = faceState;

    // 2. Crisp acknowledgment nod trigger
    if (acknowledgmentNonce !== this.lastAckNonce) {
      this.lastAckNonce = acknowledgmentNonce;
      this.ackTimer = 0.44;
    }
    if (this.ackTimer > 0) {
      this.ackTimer = Math.max(0, this.ackTimer - dt);
    }

    // 2b. Subtle organic listening micro-nods while user speaks (keeps conversation alive)
    let listeningBrowPulse = 0;
    if (faceState === 'listening' && !reducedMotion) {
      if (elapsed >= this.nextListenNodAt && this.listenNodTimer <= 0) {
        this.listenNodTimer = 0.48;
        this.nextListenNodAt = elapsed + 2.3 + Math.random() * 1.4;
      }
      if (this.listenNodTimer > 0) {
        this.listenNodTimer = Math.max(0, this.listenNodTimer - dt);
        const p = (0.48 - this.listenNodTimer) / 0.48;
        listeningBrowPulse = Math.sin(p * Math.PI) * 0.0035 * animScale;
      }
    } else {
      this.listenNodTimer = 0;
    }

    // 3. Brief intentional glance toward presentation wing in Intelligence mode
    if (
      presenterGesturesEnabled &&
      contentGlanceNonce !== this.lastGlanceNonce &&
      mode === 'intelligence' &&
      faceState !== 'listening' &&
      contentGlanceSide !== 'center'
    ) {
      this.lastGlanceNonce = contentGlanceNonce;
      this.glanceDir = contentGlanceSide;
      this.glanceTimer = 0.78;
    }
    if (this.glanceTimer > 0) {
      this.glanceTimer = Math.max(0, this.glanceTimer - dt);
      if (this.glanceTimer === 0) {
        this.glanceDir = 'center';
      }
    }

    if (selectionGlanceNonce !== this.lastSelectionGlanceNonce) {
      this.lastSelectionGlanceNonce = selectionGlanceNonce;
      if (
        presenterGesturesEnabled &&
        mode === 'intelligence' &&
        faceState !== 'listening' &&
        selectionGlanceSide !== 'center' &&
        !reducedMotion
      ) {
        this.selectionGlanceDir = selectionGlanceSide;
        this.selectionGlanceTimer = 0.65;
      }
    }
    if (this.selectionGlanceTimer > 0) {
      this.selectionGlanceTimer = Math.max(0, this.selectionGlanceTimer - dt);
      if (this.selectionGlanceTimer === 0) {
        this.selectionGlanceDir = 'center';
      }
    }

    // 4. Natural organic blink cadence with occasional natural double-blink
    if (!reducedMotion) {
      if (!this.isBlinking && elapsed >= this.nextBlinkAt) {
        this.isBlinking = true;
        this.blinkProgress = 0;
      }
      if (this.isBlinking) {
        this.blinkProgress += dt / 0.135;
        if (this.blinkProgress >= 1) {
          this.isBlinking = false;
          this.blinkProgress = 0;
          if (this.queuedDoubleBlink) {
            this.queuedDoubleBlink = false;
            this.nextBlinkAt = elapsed + 0.14;
          } else {
            this.queuedDoubleBlink = Math.random() < 0.18;
            const blinkMult = THREE.MathUtils.clamp(moodBlinkScale, 0.6, 1.45);
            this.nextBlinkAt = elapsed + (2.9 + Math.random() * 2.9) / blinkMult;
          }
        }
      }
    } else {
      this.isBlinking = false;
      this.blinkProgress = 0;
    }

    const blinkFactor = this.isBlinking
      ? Math.sin(this.blinkProgress * Math.PI)
      : 0;
    const baseOpen = expr.eyeScaleY;
    const eyeScaleY = THREE.MathUtils.clamp(
      baseOpen * (1 - blinkFactor * 0.93),
      0.06,
      1.22
    );

    // 5. Compute exact eye-bridge-to-camera-lens alignment vector in world space
    this.eyeWorldProbe.set(0, 1.194, 0.308);
    const dx = cameraPosition.x - this.eyeWorldProbe.x;
    const dy = cameraPosition.y - this.eyeWorldProbe.y;
    const dz = Math.max(0.6, cameraPosition.z - this.eyeWorldProbe.z);

    const cameraLockYaw = THREE.MathUtils.clamp(Math.atan2(dx, dz) * 0.72, -0.18, 0.18);
    const cameraLockPitch = THREE.MathUtils.clamp(Math.atan2(-dy, dz) * 0.85, -0.12, 0.24);

    let offsetYaw = 0;
    let offsetPitch = expr.headPitchBias * animScale;
    let targetRoll = expr.headTiltZ * animScale;
    let pupilX = 0;
    const basePupilY = THREE.MathUtils.clamp(dy * 0.008, -0.005, 0.004);
    let pupilY = basePupilY;

    if (faceState === 'listening') {
      const listenAge = elapsed - this.listeningStartedAt;
      const microSway = reducedMotion ? 0 : Math.sin(listenAge * 1.15) * 0.006 * animScale;
      targetRoll = expr.headTiltZ * animScale + microSway + gestureHeadRoll;
      offsetYaw = (reducedMotion ? 0 : Math.sin(listenAge * 0.7) * 0.005 * animScale) + gestureHeadYaw;
      offsetPitch += gestureHeadPitch;
    } else if (
      presenterGesturesEnabled &&
      (researchPhase === 'investigation' || researchPhase === 'analysis') &&
      !isSpeaking &&
      researchGlanceSide !== 'center' &&
      !reducedMotion
    ) {
      const sign = researchGlanceSide === 'left' ? -1 : 1;
      const scanWave = 0.65 + 0.35 * Math.sin(elapsed * 1.9);
      offsetYaw = sign * 0.24 * scanWave * animScale;
      offsetPitch = -0.03 * animScale;
      pupilX = sign * 0.011;
      pupilY = basePupilY + 0.002;
      targetRoll = sign * -0.02 * animScale;
    } else if (faceState === 'thinking' && !reducedMotion) {
      const thinkElapsed = elapsed - this.thinkingStartedAt;
      const cycle = thinkElapsed % 2.5;
      if (cycle < 1.15) {
        offsetYaw = 0.088 * animScale;
        offsetPitch = -0.044 * animScale;
        pupilX = 0.009;
        pupilY = basePupilY + 0.006;
      } else {
        offsetYaw = 0.022 * animScale;
        offsetPitch = -0.012 * animScale;
        pupilX = 0.002;
      }
      targetRoll = (0.026 + expr.headTiltZ * 0.5) * animScale;
    } else if (this.selectionGlanceTimer > 0 && mode === 'intelligence' && !reducedMotion) {
      const envelope = Math.sin((this.selectionGlanceTimer / 0.65) * Math.PI);
      const sign = this.selectionGlanceDir === 'left' ? -1 : 1;
      offsetYaw = sign * 0.16 * envelope * animScale;
      offsetPitch += 0.018 * envelope * animScale;
      pupilX = sign * 0.012 * envelope;
      pupilY = basePupilY - 0.002 * envelope;
    } else if (this.glanceTimer > 0 && mode === 'intelligence' && !reducedMotion) {
      const envelope = Math.sin((this.glanceTimer / 0.78) * Math.PI);
      const sign = this.glanceDir === 'left' ? -1 : 1;
      offsetYaw = sign * 0.145 * envelope * animScale;
      offsetPitch += 0.015 * envelope * animScale;
      pupilX = sign * 0.011 * envelope;
      pupilY = basePupilY - 0.002 * envelope;
    } else if (
      faceState === 'idle' &&
      pointerActive &&
      elapsed - lastPointerMoveAt < 1.4 &&
      !reducedMotion
    ) {
      const fade = 1 - Math.max(0, (elapsed - lastPointerMoveAt) / 1.4);
      offsetYaw = THREE.MathUtils.clamp(pointerNorm.x * 0.09 * fade * animScale, -0.1, 0.1);
      offsetPitch += THREE.MathUtils.clamp(-pointerNorm.y * 0.055 * fade * animScale, -0.07, 0.07);
      pupilX = THREE.MathUtils.clamp(pointerNorm.x * 0.0075 * fade, -0.008, 0.008);
      pupilY = basePupilY + THREE.MathUtils.clamp(pointerNorm.y * 0.006 * fade, -0.007, 0.007);
    } else if (idleScale > 0 && faceState === 'idle') {
      offsetYaw = (Math.sin(elapsed * 0.44) * 0.016 + Math.sin(elapsed * 1.13) * 0.005) * idleScale;
      offsetPitch += Math.cos(elapsed * 0.58) * 0.01 * idleScale;
      targetRoll += Math.sin(elapsed * 0.36) * 0.01 * idleScale;
      // Subtle living micro-saccades during quiet idle so gaze feels genuinely attentive
      const saccadeCycle = Math.sin(elapsed * 0.83) * Math.sin(elapsed * 1.97);
      if (Math.abs(saccadeCycle) > 0.62) {
        pupilX += Math.sign(saccadeCycle) * 0.0045 * idleScale;
        pupilY += Math.cos(elapsed * 1.31) * 0.0025 * idleScale;
      }
    }

    // Conversational cadence while speaking without breaking eye contact
    if (
      isSpeaking &&
      !reducedMotion &&
      this.glanceTimer <= 0 &&
      this.selectionGlanceTimer <= 0
    ) {
      const primary = expressionBlend?.primary;
      const cadenceMult =
        (primary === 'excited' || primary === 'amused' || primary === 'playful' || primary === 'laughing'
          ? 1.32
          : primary === 'concerned' || primary === 'sad'
          ? 0.65
          : 1.0) * animScale;
      offsetPitch += Math.sin(elapsed * 3.6) * 0.011 * cadenceMult + emphasisHold * 0.025 * animScale;
      offsetYaw += Math.sin(elapsed * 1.85) * 0.014 * cadenceMult;
      targetRoll += Math.sin(elapsed * 1.35) * 0.012 * cadenceMult;
    }

    // Apply coordinated gesture head/eye overlays when not already suppressed
    if (faceState !== 'listening') {
      offsetYaw += gestureHeadYaw;
      offsetPitch += gestureHeadPitch;
      targetRoll += gestureHeadRoll;
      pupilX += gesturePupilX;
      pupilY += gesturePupilY;
      void gestureGlanceSide;
    }

    let ackNodOffset = gestureHeadNod;
    if (this.ackTimer > 0 && !reducedMotion) {
      const p = (0.44 - this.ackTimer) / 0.44;
      ackNodOffset += Math.sin(p * Math.PI * 2) * 0.072 * (1 - p * 0.35) * animScale;
    } else if (this.listenNodTimer > 0 && !reducedMotion && Math.abs(gestureHeadNod) < 0.01) {
      const p = (0.48 - this.listenNodTimer) / 0.48;
      ackNodOffset += Math.sin(p * Math.PI) * 0.036 * animScale;
    }

    void rig;

    return {
      targetYaw: cameraLockYaw + offsetYaw,
      targetPitch: cameraLockPitch + offsetPitch,
      targetRoll,
      pupilX: THREE.MathUtils.clamp(pupilX, -0.011, 0.011),
      pupilY: THREE.MathUtils.clamp(pupilY, -0.0085, 0.0085),
      eyeScaleY,
      blinkFactor,
      ackNodOffset,
      listeningBrowPulse,
      headDamp: reducedMotion ? 20 : interruptedOrListening || faceState === 'listening' ? 15.5 : 9.2,
      eyeDamp: reducedMotion ? 24 : 18,
    };
  }
}
