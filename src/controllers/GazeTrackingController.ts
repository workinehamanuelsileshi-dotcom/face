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
    } = input;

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
        listeningBrowPulse = Math.sin(p * Math.PI) * 0.0035;
      }
    } else {
      this.listenNodTimer = 0;
    }

    // 3. Brief intentional glance toward presentation wing in Intelligence mode
    if (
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
            this.nextBlinkAt = elapsed + 2.9 + Math.random() * 2.9;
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
      1.14
    );

    // 5. Compute exact eye-bridge-to-camera-lens alignment vector in world space
    this.eyeWorldProbe.set(0, 1.396, 0.312);
    const dx = cameraPosition.x - this.eyeWorldProbe.x;
    const dy = cameraPosition.y - this.eyeWorldProbe.y;
    const dz = Math.max(0.6, cameraPosition.z - this.eyeWorldProbe.z);

    const cameraLockYaw = THREE.MathUtils.clamp(Math.atan2(dx, dz) * 0.72, -0.18, 0.18);
    const cameraLockPitch = THREE.MathUtils.clamp(Math.atan2(-dy, dz) * 0.85, -0.12, 0.24);

    let offsetYaw = 0;
    let offsetPitch = expr.headPitchBias;
    let targetRoll = expr.headTiltZ;
    let pupilX = 0;
    const basePupilY = THREE.MathUtils.clamp(dy * 0.008, -0.005, 0.004);
    let pupilY = basePupilY;

    if (faceState === 'listening') {
      // Locked directly onto speaker with attentive tilt + subtle natural micro-drift
      const listenAge = elapsed - this.listeningStartedAt;
      const microSway = reducedMotion ? 0 : Math.sin(listenAge * 1.15) * 0.007;
      targetRoll = expr.headTiltZ + microSway;
      offsetYaw = reducedMotion ? 0 : Math.sin(listenAge * 0.7) * 0.006;
    } else if (
      (researchPhase === 'investigation' || researchPhase === 'analysis') &&
      !isSpeaking &&
      researchGlanceSide !== 'center' &&
      !reducedMotion
    ) {
      const sign = researchGlanceSide === 'left' ? -1 : 1;
      const scanWave = 0.65 + 0.35 * Math.sin(elapsed * 1.9);
      offsetYaw = sign * 0.24 * scanWave;
      offsetPitch = -0.03;
      pupilX = sign * 0.011;
      pupilY = basePupilY + 0.002;
      targetRoll = sign * -0.02;
    } else if (faceState === 'thinking' && !reducedMotion) {
      const thinkElapsed = elapsed - this.thinkingStartedAt;
      const cycle = thinkElapsed % 2.5;
      if (cycle < 1.15) {
        offsetYaw = 0.088;
        offsetPitch = -0.044;
        pupilX = 0.009;
        pupilY = basePupilY + 0.006;
      } else {
        offsetYaw = 0.022;
        offsetPitch = -0.012;
        pupilX = 0.002;
      }
      targetRoll = 0.026 + expr.headTiltZ * 0.5;
    } else if (this.selectionGlanceTimer > 0 && mode === 'intelligence' && !reducedMotion) {
      const envelope = Math.sin((this.selectionGlanceTimer / 0.65) * Math.PI);
      const sign = this.selectionGlanceDir === 'left' ? -1 : 1;
      offsetYaw = sign * 0.16 * envelope;
      offsetPitch += 0.018 * envelope;
      pupilX = sign * 0.012 * envelope;
      pupilY = basePupilY - 0.002 * envelope;
    } else if (this.glanceTimer > 0 && mode === 'intelligence' && !reducedMotion) {
      const envelope = Math.sin((this.glanceTimer / 0.78) * Math.PI);
      const sign = this.glanceDir === 'left' ? -1 : 1;
      offsetYaw = sign * 0.145 * envelope;
      offsetPitch += 0.015 * envelope;
      pupilX = sign * 0.011 * envelope;
      pupilY = basePupilY - 0.002 * envelope;
    } else if (
      faceState === 'idle' &&
      pointerActive &&
      elapsed - lastPointerMoveAt < 1.4 &&
      !reducedMotion
    ) {
      const fade = 1 - Math.max(0, (elapsed - lastPointerMoveAt) / 1.4);
      offsetYaw = THREE.MathUtils.clamp(pointerNorm.x * 0.09 * fade, -0.09, 0.09);
      offsetPitch += THREE.MathUtils.clamp(-pointerNorm.y * 0.055 * fade, -0.06, 0.06);
      pupilX = THREE.MathUtils.clamp(pointerNorm.x * 0.0075 * fade, -0.008, 0.008);
      pupilY = basePupilY + THREE.MathUtils.clamp(pointerNorm.y * 0.006 * fade, -0.007, 0.007);
    } else if (!reducedMotion && faceState === 'idle') {
      // Subtle living micro-presence while holding warm eye contact
      offsetYaw = Math.sin(elapsed * 0.44) * 0.016 + Math.sin(elapsed * 1.13) * 0.005;
      offsetPitch += Math.cos(elapsed * 0.58) * 0.01;
      targetRoll += Math.sin(elapsed * 0.36) * 0.01;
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
        primary === 'excited' || primary === 'amused'
          ? 1.3
          : primary === 'concerned'
          ? 0.72
          : 1.0;
      offsetPitch += Math.sin(elapsed * 3.6) * 0.011 * cadenceMult + emphasisHold * 0.025;
      offsetYaw += Math.sin(elapsed * 1.85) * 0.014 * cadenceMult;
      targetRoll += Math.sin(elapsed * 1.35) * 0.012;
    }

    let ackNodOffset = 0;
    if (this.ackTimer > 0 && !reducedMotion) {
      const p = (0.44 - this.ackTimer) / 0.44;
      ackNodOffset = Math.sin(p * Math.PI * 2) * 0.072 * (1 - p * 0.35);
    } else if (this.listenNodTimer > 0 && !reducedMotion) {
      const p = (0.48 - this.listenNodTimer) / 0.48;
      ackNodOffset = Math.sin(p * Math.PI) * 0.036;
    }

    void rig;

    return {
      targetYaw: cameraLockYaw + offsetYaw,
      targetPitch: cameraLockPitch + offsetPitch,
      targetRoll,
      pupilX: THREE.MathUtils.clamp(pupilX, -0.014, 0.014),
      pupilY: THREE.MathUtils.clamp(pupilY, -0.01, 0.01),
      eyeScaleY,
      blinkFactor,
      ackNodOffset,
      listeningBrowPulse,
      headDamp: reducedMotion ? 20 : interruptedOrListening || faceState === 'listening' ? 15.5 : 9.2,
      eyeDamp: reducedMotion ? 24 : 15,
    };
  }
}
