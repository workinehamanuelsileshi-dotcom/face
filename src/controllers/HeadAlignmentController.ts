import * as THREE from 'three';
import { CommunicationState } from '../types';
import { RobotRigHandles } from '../3d/Robot3DModel';
import { GazeSolution } from './GazeTrackingController';

import { RobotBehaviorContext } from './PresentationAwarenessController';

export interface HeadAlignmentInput {
  dt: number;
  elapsed: number;
  faceState: CommunicationState;
  behaviorContext?: RobotBehaviorContext;
  speechAmplitude: number;
  isSpeaking: boolean;
  reducedMotion: boolean;
  gaze: GazeSolution;
}

/**
 * Distributes camera-locked gaze naturally across neck (~32%), head (~68%),
 * optical eye pupils, brow posture, collar glow, and speech-synced mouth articulation.
 */
export class HeadAlignmentController {
  update(rig: RobotRigHandles, input: HeadAlignmentInput): void {
    const {
      dt,
      elapsed,
      faceState,
      behaviorContext = 'neutral',
      speechAmplitude,
      isSpeaking,
      reducedMotion,
      gaze,
    } = input;

    const neckYaw = gaze.targetYaw * 0.32;
    const neckPitch = gaze.targetPitch * 0.28;
    const headYaw = gaze.targetYaw * 0.68;
    const headPitch = gaze.targetPitch * 0.72 + gaze.ackNodOffset;

    rig.neckPivot.rotation.y = THREE.MathUtils.damp(
      rig.neckPivot.rotation.y,
      neckYaw,
      gaze.headDamp,
      dt
    );
    rig.neckPivot.rotation.x = THREE.MathUtils.damp(
      rig.neckPivot.rotation.x,
      neckPitch,
      gaze.headDamp,
      dt
    );

    rig.headPivot.rotation.y = THREE.MathUtils.damp(
      rig.headPivot.rotation.y,
      headYaw,
      gaze.headDamp,
      dt
    );
    rig.headPivot.rotation.x = THREE.MathUtils.damp(
      rig.headPivot.rotation.x,
      headPitch,
      gaze.headDamp,
      dt
    );
    rig.headPivot.rotation.z = THREE.MathUtils.damp(
      rig.headPivot.rotation.z,
      gaze.targetRoll,
      gaze.headDamp,
      dt
    );

    // Optical eye domes & pupils
    rig.eyeLeftGroup.scale.y = gaze.eyeScaleY;
    rig.eyeRightGroup.scale.y = gaze.eyeScaleY;

    rig.pupilLeft.position.x = THREE.MathUtils.damp(
      rig.pupilLeft.position.x,
      gaze.pupilX,
      gaze.eyeDamp,
      dt
    );
    rig.pupilLeft.position.y = THREE.MathUtils.damp(
      rig.pupilLeft.position.y,
      gaze.pupilY,
      gaze.eyeDamp,
      dt
    );
    rig.pupilRight.position.x = THREE.MathUtils.damp(
      rig.pupilRight.position.x,
      gaze.pupilX,
      gaze.eyeDamp,
      dt
    );
    rig.pupilRight.position.y = THREE.MathUtils.damp(
      rig.pupilRight.position.y,
      gaze.pupilY,
      gaze.eyeDamp,
      dt
    );

    // Delicate brow articulation
    let browLift = 0;
    if (faceState === 'listening' || faceState === 'understanding' || behaviorContext === 'greeting') {
      browLift = 0.008;
    } else if (behaviorContext === 'emphasizing') {
      browLift = 0.009;
    } else if (faceState === 'thinking') {
      browLift = -0.003;
    } else if (isSpeaking) {
      browLift = speechAmplitude * 0.007;
    }

    rig.browLeft.position.y = THREE.MathUtils.damp(
      rig.browLeft.position.y,
      0.114 + browLift,
      11,
      dt
    );
    rig.browRight.position.y = THREE.MathUtils.damp(
      rig.browRight.position.y,
      0.114 + (faceState === 'thinking' ? 0.004 : browLift),
      11,
      dt
    );

    // Speech-driven mouth articulation
    const amp = isSpeaking ? THREE.MathUtils.clamp(speechAmplitude, 0.04, 1) : 0;
    const isActivelyOpening = isSpeaking && amp > 0.06;

    if (isActivelyOpening) {
      rig.mouthAperture.visible = true;
      rig.mouthCurve.visible = false;
      const organicVariation = reducedMotion ? 1 : 0.88 + 0.16 * Math.sin(elapsed * 16);
      const targetScaleY = THREE.MathUtils.clamp(
        0.14 + amp * 0.72 * organicVariation,
        0.12,
        0.92
      );
      const targetScaleX = THREE.MathUtils.clamp(
        0.95 + (1 - amp) * 0.28,
        0.88,
        1.24
      );

      rig.mouthAperture.scale.y = THREE.MathUtils.damp(
        rig.mouthAperture.scale.y,
        targetScaleY,
        24,
        dt
      );
      rig.mouthAperture.scale.x = THREE.MathUtils.damp(
        rig.mouthAperture.scale.x,
        targetScaleX,
        20,
        dt
      );
    } else {
      rig.mouthAperture.visible = false;
      rig.mouthCurve.visible = true;
      const smileX =
        faceState === 'understanding' ? 1.08 : faceState === 'thinking' ? 0.88 : 1.0;
      const smileY = faceState === 'thinking' ? 0.45 : 1.0;
      rig.mouthCurve.scale.x = THREE.MathUtils.damp(rig.mouthCurve.scale.x, smileX, 10, dt);
      rig.mouthCurve.scale.y = THREE.MathUtils.damp(rig.mouthCurve.scale.y, smileY, 10, dt);
    }

    // Subtle collar status ring (#647F9B)
    let targetGlow = 0.04;
    if (faceState === 'listening') {
      targetGlow = 0.34 + (reducedMotion ? 0 : Math.sin(elapsed * 3.5) * 0.08);
    } else if (faceState === 'thinking') {
      targetGlow = 0.24 + (reducedMotion ? 0 : Math.sin(elapsed * 2.4) * 0.06);
    } else if (faceState === 'understanding') {
      targetGlow = 0.3;
    } else if (isSpeaking) {
      targetGlow = 0.18 + amp * 0.22;
    }

    rig.collarIndicatorMat.emissiveIntensity = THREE.MathUtils.damp(
      rig.collarIndicatorMat.emissiveIntensity,
      targetGlow,
      8,
      dt
    );
  }
}
