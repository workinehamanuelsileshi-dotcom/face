import * as THREE from 'three';
import { CommunicationState, ExpressionBlend } from '../types';
import { RobotRigHandles } from '../3d/Robot3DModel';
import { GazeSolution } from './GazeTrackingController';
import { RobotBehaviorContext } from './PresentationAwarenessController';
import { resolveBlendedExpressionProfile } from '../engines/FaceExpressionEngine';

export interface HeadAlignmentInput {
  dt: number;
  elapsed: number;
  faceState: CommunicationState;
  expressionBlend?: ExpressionBlend;
  behaviorContext?: RobotBehaviorContext;
  speechAmplitude: number;
  isSpeaking: boolean;
  reducedMotion: boolean;
  gaze: GazeSolution;
}

/**
 * Distributes camera-locked gaze across neck (~32%) and head (~68%), while driving
 * smooth facial expressions across optical eyes, pupils, eyebrows (height & tilt),
 * mouth curve, collar glow, and audio-synced mouth articulation.
 */
export class HeadAlignmentController {
  update(rig: RobotRigHandles, input: HeadAlignmentInput): void {
    const {
      dt,
      elapsed,
      faceState,
      expressionBlend,
      behaviorContext = 'neutral',
      speechAmplitude,
      isSpeaking,
      reducedMotion,
      gaze,
    } = input;

    const expr = resolveBlendedExpressionProfile(expressionBlend, faceState);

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

    // Optical eye domes: smooth expression aperture + natural asymmetry + blink factor
    const blinkMultiplier = 1 - gaze.blinkFactor * 0.93;
    const leftEyeTargetY = THREE.MathUtils.clamp(
      (expr.eyeScaleY - expr.eyeAsymmetry * 0.5) * blinkMultiplier,
      0.06,
      1.15
    );
    const rightEyeTargetY = THREE.MathUtils.clamp(
      (expr.eyeScaleY + expr.eyeAsymmetry * 0.5) * blinkMultiplier,
      0.06,
      1.15
    );
    const eyeDampY = gaze.blinkFactor > 0.02 ? 32 : 12;

    rig.eyeLeftGroup.scale.y = THREE.MathUtils.damp(
      rig.eyeLeftGroup.scale.y,
      leftEyeTargetY,
      eyeDampY,
      dt
    );
    rig.eyeRightGroup.scale.y = THREE.MathUtils.damp(
      rig.eyeRightGroup.scale.y,
      rightEyeTargetY,
      eyeDampY,
      dt
    );
    rig.eyeLeftGroup.scale.x = THREE.MathUtils.damp(
      rig.eyeLeftGroup.scale.x,
      expr.eyeScaleX,
      12,
      dt
    );
    rig.eyeRightGroup.scale.x = THREE.MathUtils.damp(
      rig.eyeRightGroup.scale.x,
      expr.eyeScaleX,
      12,
      dt
    );

    // Pupils position + expressive subtle dilation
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

    rig.pupilLeft.scale.x = THREE.MathUtils.damp(rig.pupilLeft.scale.x, expr.pupilScale, 10, dt);
    rig.pupilLeft.scale.y = THREE.MathUtils.damp(rig.pupilLeft.scale.y, expr.pupilScale, 10, dt);
    rig.pupilRight.scale.x = THREE.MathUtils.damp(rig.pupilRight.scale.x, expr.pupilScale, 10, dt);
    rig.pupilRight.scale.y = THREE.MathUtils.damp(rig.pupilRight.scale.y, expr.pupilScale, 10, dt);

    // Delicate expressive eyebrow articulation (vertical lift + inner/outer tilt)
    const speechBrowBeat =
      isSpeaking && faceState !== 'listening'
        ? speechAmplitude * 0.0055
        : 0;
    const contextEmphasisLift = behaviorContext === 'emphasizing' ? 0.004 : 0;
    const extraBrowLift = speechBrowBeat + contextEmphasisLift + gaze.listeningBrowPulse;

    rig.browLeft.position.y = THREE.MathUtils.damp(
      rig.browLeft.position.y,
      0.114 + expr.browLeftY + extraBrowLift,
      11.5,
      dt
    );
    rig.browRight.position.y = THREE.MathUtils.damp(
      rig.browRight.position.y,
      0.114 + expr.browRightY + extraBrowLift,
      11.5,
      dt
    );
    rig.browLeft.rotation.z = THREE.MathUtils.damp(
      rig.browLeft.rotation.z,
      expr.browLeftRotZ,
      11.5,
      dt
    );
    rig.browRight.rotation.z = THREE.MathUtils.damp(
      rig.browRight.rotation.z,
      expr.browRightRotZ,
      11.5,
      dt
    );

    // Strictly closed mouth when listening (never triggers lip movement on user voice or silence)
    const canArticulateSpeech = isSpeaking && faceState !== 'listening';
    const amp = canArticulateSpeech ? THREE.MathUtils.clamp(speechAmplitude, 0.04, 1) : 0;
    const isActivelyOpening = canArticulateSpeech && amp > 0.06;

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
        (0.92 + (1 - amp) * 0.26) * expr.speakingWidthBias,
        0.82,
        1.32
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
      rig.mouthCurve.scale.x = THREE.MathUtils.damp(
        rig.mouthCurve.scale.x,
        expr.mouthCurveScaleX,
        10.5,
        dt
      );
      rig.mouthCurve.scale.y = THREE.MathUtils.damp(
        rig.mouthCurve.scale.y,
        expr.mouthCurveScaleY,
        10.5,
        dt
      );
      rig.mouthCurve.position.y = THREE.MathUtils.damp(
        rig.mouthCurve.position.y,
        -0.072 + expr.mouthCurvePosY,
        10.5,
        dt
      );
      rig.mouthCurve.rotation.z = THREE.MathUtils.damp(
        rig.mouthCurve.rotation.z,
        expr.mouthCurveRotZ,
        10.5,
        dt
      );
    }

    // Subtle collar status ring (#647F9B)
    let targetGlow = 0.04 + expr.collarGlowBias;
    if (faceState === 'listening') {
      targetGlow = 0.34 + (reducedMotion ? 0 : Math.sin(elapsed * 3.5) * 0.08);
    } else if (faceState === 'thinking') {
      targetGlow = 0.24 + (reducedMotion ? 0 : Math.sin(elapsed * 2.4) * 0.06);
    } else if (faceState === 'understanding') {
      targetGlow = 0.28 + expr.collarGlowBias * 0.5;
    } else if (canArticulateSpeech) {
      targetGlow = 0.16 + amp * 0.22 + expr.collarGlowBias * 0.4;
    }

    rig.collarIndicatorMat.emissiveIntensity = THREE.MathUtils.damp(
      rig.collarIndicatorMat.emissiveIntensity,
      targetGlow,
      8,
      dt
    );
  }
}
