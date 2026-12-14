import * as THREE from 'three';
import { CommunicationState, PresentationMode, ResearchPhase } from '../types';
import { RobotRigHandles } from '../3d/Robot3DModel';

export interface GazeTrackingInput {
  dt: number;
  elapsed: number;
  mode: PresentationMode;
  researchPhase?: ResearchPhase;
  faceState: CommunicationState;
  isSpeaking: boolean;
  acknowledgmentNonce: number;
  pointerNorm: { x: number; y: number };
  pointerActive: boolean;
  lastPointerMoveAt: number;
  contentGlanceSide: 'left' | 'right' | 'center';
  contentGlanceNonce: number;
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
  ackNodOffset: number;
  headDamp: number;
  eyeDamp: number;
}

/**
 * Maintains direct, steady eye contact ("Face Lock") with the person looking into
 * the camera lens across both close-up Companion mode and pulled-back Intelligence mode,
 * with purposeful glances toward spatial holographic panels during active investigation.
 */
export class GazeTrackingController {
  private lastAckNonce = 0;
  private ackTimer = 0;
  private nextBlinkAt = 3.2;
  private blinkProgress = 0;
  private isBlinking = false;

  private lastGlanceNonce = 0;
  private glanceTimer = 0;
  private glanceDir: 'left' | 'right' | 'center' = 'center';

  private lastFaceState: CommunicationState = 'idle';
  private thinkingStartedAt = 0;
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
      isSpeaking,
      acknowledgmentNonce,
      pointerNorm,
      pointerActive,
      lastPointerMoveAt,
      contentGlanceSide,
      contentGlanceNonce,
      researchGlanceSide = 'center',
      emphasisHold = 0,
      reducedMotion,
      cameraPosition,
    } = input;

    // 1. Track state transitions so interruption or listening snaps eye lock immediately to user
    const interruptedOrListening =
      faceState === 'listening' && this.lastFaceState !== 'listening';
    if (interruptedOrListening) {
      this.glanceTimer = 0;
      this.glanceDir = 'center';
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

    // 3. Brief intentional glance toward presentation wing when a card/chart cue fires,
    //    then automatically restores eye contact directly back to the camera/user.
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

    // 4. Natural organic blink cadence (3.5s - 6.2s, crisp 140ms blink)
    if (!reducedMotion) {
      if (!this.isBlinking && elapsed >= this.nextBlinkAt) {
        this.isBlinking = true;
        this.blinkProgress = 0;
      }
      if (this.isBlinking) {
        this.blinkProgress += dt / 0.14;
        if (this.blinkProgress >= 1) {
          this.isBlinking = false;
          this.blinkProgress = 0;
          this.nextBlinkAt = elapsed + 3.5 + Math.random() * 2.7;
        }
      }
    } else {
      this.isBlinking = false;
      this.blinkProgress = 0;
    }

    const blinkFactor = this.isBlinking
      ? Math.sin(this.blinkProgress * Math.PI)
      : 0;
    const baseOpen = faceState === 'listening' ? 1.04 : 1.0;
    const eyeScaleY = THREE.MathUtils.clamp(
      baseOpen * (1 - blinkFactor * 0.93),
      0.06,
      1.08
    );

    // 5. Compute exact eye-bridge-to-camera-lens alignment vector in world space
    //    Eye bridge world origin sits around y = 1.396, z = 0.312 at neutral pose.
    this.eyeWorldProbe.set(0, 1.396, 0.312);
    const dx = cameraPosition.x - this.eyeWorldProbe.x;
    const dy = cameraPosition.y - this.eyeWorldProbe.y;
    const dz = Math.max(0.6, cameraPosition.z - this.eyeWorldProbe.z);

    // Right-hand rule: +rotation.x tilts face DOWN toward lower camera; +rotation.y turns face toward +X
    const cameraLockYaw = THREE.MathUtils.clamp(Math.atan2(dx, dz) * 0.72, -0.18, 0.18);
    const cameraLockPitch = THREE.MathUtils.clamp(Math.atan2(-dy, dz) * 0.85, -0.12, 0.24);

    let offsetYaw = 0;
    let offsetPitch = 0;
    let targetRoll = 0;
    let pupilX = 0;
    let pupilY = 0;

    // Tiny vertical eye-line lock compensation so pupils aim cleanly at lens center
    const basePupilY = THREE.MathUtils.clamp(dy * 0.008, -0.005, 0.004);
    pupilY = basePupilY;

    if (faceState === 'listening') {
      // Locked directly onto the speaker/camera with attentive stillness
      targetRoll = -0.014;
    } else if (
      (researchPhase === 'investigation' || researchPhase === 'analysis') &&
      !isSpeaking &&
      researchGlanceSide !== 'center' &&
      !reducedMotion
    ) {
      // Purposeful glance toward spatial panels during investigation/analysis
      const sign = researchGlanceSide === 'left' ? -1 : 1;
      const scanWave = 0.65 + 0.35 * Math.sin(elapsed * 1.9);
      offsetYaw = sign * 0.24 * scanWave;
      offsetPitch = -0.03;
      pupilX = sign * 0.011;
      pupilY = basePupilY + 0.002;
      targetRoll = sign * -0.02;
    } else if (faceState === 'thinking' && !reducedMotion) {
      // Brief subtle reflective thought glance (~1.1s cycle), returning cleanly to user
      const thinkElapsed = elapsed - this.thinkingStartedAt;
      const cycle = thinkElapsed % 2.4;
      if (cycle < 1.1) {
        offsetYaw = 0.085;
        offsetPitch = -0.042;
        pupilX = 0.009;
        pupilY = basePupilY + 0.006;
      } else {
        offsetYaw = 0.02;
        offsetPitch = -0.01;
        pupilX = 0.002;
      }
      targetRoll = 0.024;
    } else if (this.glanceTimer > 0 && mode === 'intelligence' && !reducedMotion) {
      // Short intentional reference glance toward card/chart, fading smoothly back to user
      const envelope = Math.sin((this.glanceTimer / 0.78) * Math.PI);
      const sign = this.glanceDir === 'left' ? -1 : 1;
      offsetYaw = sign * 0.145 * envelope;
      offsetPitch = 0.015 * envelope;
      pupilX = sign * 0.011 * envelope;
      pupilY = basePupilY - 0.002 * envelope;
    } else if (
      faceState === 'idle' &&
      pointerActive &&
      elapsed - lastPointerMoveAt < 1.4 &&
      !reducedMotion
    ) {
      // Subtle temporary awareness only during active pointer movement, then returns to camera lock
      const fade = 1 - Math.max(0, (elapsed - lastPointerMoveAt) / 1.4);
      offsetYaw = THREE.MathUtils.clamp(pointerNorm.x * 0.09 * fade, -0.09, 0.09);
      offsetPitch = THREE.MathUtils.clamp(-pointerNorm.y * 0.055 * fade, -0.06, 0.06);
      pupilX = THREE.MathUtils.clamp(pointerNorm.x * 0.0075 * fade, -0.008, 0.008);
      pupilY = basePupilY + THREE.MathUtils.clamp(pointerNorm.y * 0.006 * fade, -0.007, 0.007);
    } else if (!reducedMotion && faceState === 'idle') {
      // Extremely gentle living presence while holding steady direct eye contact
      offsetYaw = Math.sin(elapsed * 0.48) * 0.014;
      offsetPitch = Math.cos(elapsed * 0.62) * 0.009;
    }

    // Gentle natural cadence while speaking without breaking eye contact
    if (isSpeaking && !reducedMotion && this.glanceTimer <= 0) {
      offsetPitch += Math.sin(elapsed * 3.8) * 0.01 + emphasisHold * 0.025;
      offsetYaw += Math.sin(elapsed * 1.9) * 0.012;
    }

    let ackNodOffset = 0;
    if (this.ackTimer > 0 && !reducedMotion) {
      const p = (0.44 - this.ackTimer) / 0.44;
      ackNodOffset = Math.sin(p * Math.PI * 2) * 0.075 * (1 - p * 0.35);
    }

    // Guard against uninitialized rig parameter access lint
    void rig;

    return {
      targetYaw: cameraLockYaw + offsetYaw,
      targetPitch: cameraLockPitch + offsetPitch,
      targetRoll,
      pupilX: THREE.MathUtils.clamp(pupilX, -0.014, 0.014),
      pupilY: THREE.MathUtils.clamp(pupilY, -0.01, 0.01),
      eyeScaleY,
      ackNodOffset,
      headDamp: reducedMotion ? 20 : interruptedOrListening || faceState === 'listening' ? 14 : 9.5,
      eyeDamp: reducedMotion ? 24 : 15,
    };
  }
}
