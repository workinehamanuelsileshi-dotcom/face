import * as THREE from 'three';
import {
  CommunicationState,
  ExpressionBlend,
  PresentationFocusTarget,
  PresentationMode,
  ResearchPhase,
} from '../types';
import { RobotRigHandles } from '../3d/Robot3DModel';
import { BodyGestureId, PoseTemplateId } from './BodyGestureLibrary';
import {
  BodyLanguageController,
  GestureTriggerOptions,
} from './BodyLanguageController';
import { GestureEnvelope } from './SpeechGestureSynchronizer';

export interface RobotSpatialInput {
  dt: number;
  elapsed: number;
  mode: PresentationMode;
  researchPhase: ResearchPhase;
  faceState: CommunicationState;
  expressionBlend?: ExpressionBlend;
  poseTemplate?: PoseTemplateId;
  isSpeaking: boolean;
  acknowledgmentNonce?: number;
  presenterPosture: 'neutral' | 'presenting' | 'listening' | 'paused';
  focus: PresentationFocusTarget;
  envelope: GestureEnvelope;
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

export interface RobotSpatialResult {
  handWorldPos: THREE.Vector3;
  handTetherActive: boolean;
  researchGlanceSide: 'left' | 'right' | 'center';
  gestureHeadYaw: number;
  gestureHeadPitch: number;
  gestureHeadRoll: number;
  gestureHeadNod: number;
  gesturePupilX: number;
  gesturePupilY: number;
  gestureGlanceSide: 'left' | 'right' | 'center';
}

/**
 * Computes physically coherent 3D world-space shoulder, elbow, wrist, finger/thumb,
 * torso, leg bounce, and coordinated gaze cues via the reusable BodyLanguageController,
 * strictly preserving Reference Image 2's organic proportions.
 */
export class RobotSpatialInteractionController {
  private bodyLanguage = new BodyLanguageController();
  private handWorldProbe = new THREE.Vector3();

  getBodyLanguageController(): BodyLanguageController {
    return this.bodyLanguage;
  }

  triggerGesture(
    gestureId: BodyGestureId,
    elapsedNow: number,
    options?: GestureTriggerOptions
  ): boolean {
    return this.bodyLanguage.triggerGesture(gestureId, elapsedNow, options);
  }

  interrupt(elapsedNow: number): void {
    this.bodyLanguage.interrupt(elapsedNow);
  }

  update(rig: RobotRigHandles, input: RobotSpatialInput): RobotSpatialResult {
    const {
      dt,
      elapsed,
      mode,
      researchPhase,
      faceState,
      expressionBlend,
      poseTemplate,
      isSpeaking,
      acknowledgmentNonce = 0,
      presenterPosture,
      focus,
      envelope,
      targetWorldPos,
      secondaryTargetWorldPos,
      hasActive3DSelection,
      isComparingObjects,
      reducedMotion,
      animationIntensity = 0.7,
      idleIntensity = 0.6,
      presenterGestureIntensity = 0.74,
      presenterGesturesEnabled = true,
    } = input;

    const snap = this.bodyLanguage.update({
      dt,
      elapsed,
      mode,
      researchPhase,
      faceState,
      expressionBlend,
      poseTemplate,
      isSpeaking,
      isSpeechPaused: envelope.isSpeechPaused,
      acknowledgmentNonce,
      presenterPosture,
      focus,
      envelope,
      recommendedGesture: envelope.recommendedGesture,
      targetWorldPos,
      secondaryTargetWorldPos,
      hasActive3DSelection,
      isComparingObjects,
      reducedMotion,
      animationIntensity,
      idleIntensity,
      presenterGestureIntensity,
      presenterGesturesEnabled,
    });

    const pose = snap.pose;
    const dampLambda = snap.dampLambda;
    const fingerDamp = snap.fingerDamp;

    // Grounded subtle body bounce & leg counterbalance
    rig.bodyPivot.position.y = THREE.MathUtils.damp(
      rig.bodyPivot.position.y,
      pose.bodyBounceY,
      dampLambda + 2,
      dt
    );
    rig.leftLegPivot.rotation.x = THREE.MathUtils.damp(
      rig.leftLegPivot.rotation.x,
      pose.leftLegPitch,
      dampLambda,
      dt
    );
    rig.rightLegPivot.rotation.x = THREE.MathUtils.damp(
      rig.rightLegPivot.rotation.x,
      pose.rightLegPitch,
      dampLambda,
      dt
    );

    // Subtle organic breathing + emotional chuckle micro-pulse without restless bouncing
    const isCompanion = mode === 'companion' && researchPhase === 'idle';
    const exprEmotion = expressionBlend?.primary || 'neutral';
    const animScale = reducedMotion
      ? 0.3
      : 0.45 + THREE.MathUtils.clamp(animationIntensity, 0.1, 1) * 0.78;
    const chucklePulse =
      isCompanion &&
      (exprEmotion === 'amused' || exprEmotion === 'playful' || exprEmotion === 'laughing') &&
      isSpeaking &&
      !reducedMotion
        ? Math.sin(elapsed * 7.2) * 0.0028 * animScale
        : 0;

    rig.torsoGroup.position.y = THREE.MathUtils.damp(
      rig.torsoGroup.position.y,
      snap.breathLift + chucklePulse + pose.torsoY,
      dampLambda,
      dt
    );
    rig.torsoGroup.rotation.x = THREE.MathUtils.damp(
      rig.torsoGroup.rotation.x,
      pose.torsoPitch,
      dampLambda,
      dt
    );
    rig.torsoGroup.rotation.y = THREE.MathUtils.damp(
      rig.torsoGroup.rotation.y,
      pose.torsoYaw,
      dampLambda,
      dt
    );
    rig.torsoGroup.rotation.z = THREE.MathUtils.damp(
      rig.torsoGroup.rotation.z,
      pose.torsoRoll,
      dampLambda,
      dt
    );

    // Left arm & wrist
    rig.leftShoulderPivot.rotation.x = THREE.MathUtils.damp(rig.leftShoulderPivot.rotation.x, pose.leftShoulderX, dampLambda, dt);
    rig.leftShoulderPivot.rotation.y = THREE.MathUtils.damp(rig.leftShoulderPivot.rotation.y, pose.leftShoulderY, dampLambda, dt);
    rig.leftShoulderPivot.rotation.z = THREE.MathUtils.damp(rig.leftShoulderPivot.rotation.z, pose.leftShoulderZ, dampLambda, dt);
    rig.leftElbowPivot.rotation.x = THREE.MathUtils.damp(rig.leftElbowPivot.rotation.x, pose.leftElbowX, dampLambda, dt);
    rig.leftElbowPivot.rotation.z = THREE.MathUtils.damp(rig.leftElbowPivot.rotation.z, pose.leftElbowZ, dampLambda, dt);
    rig.leftWristPivot.rotation.x = THREE.MathUtils.damp(rig.leftWristPivot.rotation.x, pose.leftWristX, dampLambda, dt);
    rig.leftWristPivot.rotation.y = THREE.MathUtils.damp(rig.leftWristPivot.rotation.y, pose.leftWristY, dampLambda, dt);
    rig.leftWristPivot.rotation.z = THREE.MathUtils.damp(rig.leftWristPivot.rotation.z, pose.leftWristZ, dampLambda, dt);

    // Right arm & wrist
    rig.rightShoulderPivot.rotation.x = THREE.MathUtils.damp(rig.rightShoulderPivot.rotation.x, pose.rightShoulderX, dampLambda, dt);
    rig.rightShoulderPivot.rotation.y = THREE.MathUtils.damp(rig.rightShoulderPivot.rotation.y, pose.rightShoulderY, dampLambda, dt);
    rig.rightShoulderPivot.rotation.z = THREE.MathUtils.damp(rig.rightShoulderPivot.rotation.z, pose.rightShoulderZ, dampLambda, dt);
    rig.rightElbowPivot.rotation.x = THREE.MathUtils.damp(rig.rightElbowPivot.rotation.x, pose.rightElbowX, dampLambda, dt);
    rig.rightElbowPivot.rotation.z = THREE.MathUtils.damp(rig.rightElbowPivot.rotation.z, pose.rightElbowZ, dampLambda, dt);
    rig.rightWristPivot.rotation.x = THREE.MathUtils.damp(rig.rightWristPivot.rotation.x, pose.rightWristX, dampLambda, dt);
    rig.rightWristPivot.rotation.y = THREE.MathUtils.damp(rig.rightWristPivot.rotation.y, pose.rightWristY, dampLambda, dt);
    rig.rightWristPivot.rotation.z = THREE.MathUtils.damp(rig.rightWristPivot.rotation.z, pose.rightWristZ, dampLambda, dt);

    // Sculpted thumb, index & fingers
    const fingers = pose.fingers;
    if (rig.leftThumbPivot) {
      rig.leftThumbPivot.rotation.x = THREE.MathUtils.damp(rig.leftThumbPivot.rotation.x, fingers.leftThumbX, fingerDamp, dt);
      rig.leftThumbPivot.rotation.z = THREE.MathUtils.damp(rig.leftThumbPivot.rotation.z, fingers.leftThumbZ, fingerDamp, dt);
    }
    if (rig.leftIndexPivot) {
      rig.leftIndexPivot.rotation.x = THREE.MathUtils.damp(rig.leftIndexPivot.rotation.x, fingers.leftIndexX, fingerDamp, dt);
      rig.leftIndexPivot.rotation.z = THREE.MathUtils.damp(rig.leftIndexPivot.rotation.z, fingers.leftIndexZ, fingerDamp, dt);
    }
    if (rig.leftFingersPivot) {
      rig.leftFingersPivot.rotation.x = THREE.MathUtils.damp(rig.leftFingersPivot.rotation.x, fingers.leftFingersX, fingerDamp, dt);
      rig.leftFingersPivot.rotation.z = THREE.MathUtils.damp(rig.leftFingersPivot.rotation.z, fingers.leftFingersZ, fingerDamp, dt);
    }
    if (rig.rightThumbPivot) {
      rig.rightThumbPivot.rotation.x = THREE.MathUtils.damp(rig.rightThumbPivot.rotation.x, fingers.rightThumbX, fingerDamp, dt);
      rig.rightThumbPivot.rotation.z = THREE.MathUtils.damp(rig.rightThumbPivot.rotation.z, fingers.rightThumbZ, fingerDamp, dt);
    }
    if (rig.rightIndexPivot) {
      rig.rightIndexPivot.rotation.x = THREE.MathUtils.damp(rig.rightIndexPivot.rotation.x, fingers.rightIndexX, fingerDamp, dt);
      rig.rightIndexPivot.rotation.z = THREE.MathUtils.damp(rig.rightIndexPivot.rotation.z, fingers.rightIndexZ, fingerDamp, dt);
    }
    if (rig.rightFingersPivot) {
      rig.rightFingersPivot.rotation.x = THREE.MathUtils.damp(rig.rightFingersPivot.rotation.x, fingers.rightFingersX, fingerDamp, dt);
      rig.rightFingersPivot.rotation.z = THREE.MathUtils.damp(rig.rightFingersPivot.rotation.z, fingers.rightFingersZ, fingerDamp, dt);
    }

    if (pose.activeHandSide === 'left') {
      rig.leftWristPivot.getWorldPosition(this.handWorldProbe);
    } else {
      rig.rightWristPivot.getWorldPosition(this.handWorldProbe);
    }

    const isInterruptOrListen = faceState === 'listening';
    const handTetherActive =
      (mode === 'intelligence' || researchPhase !== 'idle') &&
      !isInterruptOrListen &&
      pose.tetherCapable &&
      pose.activeHandSide !== 'none';

    const researchGlanceSide: 'left' | 'right' | 'center' =
      pose.glanceSide !== 'center'
        ? pose.glanceSide
        : (hasActive3DSelection ||
            researchPhase === 'investigation' ||
            researchPhase === 'analysis') &&
          !isInterruptOrListen &&
          !isSpeaking
        ? targetWorldPos.x < -0.1
          ? 'left'
          : targetWorldPos.x > 0.1
          ? 'right'
          : 'center'
        : 'center';

    return {
      handWorldPos: this.handWorldProbe,
      handTetherActive,
      researchGlanceSide,
      gestureHeadYaw: pose.headYawOffset,
      gestureHeadPitch: pose.headPitchOffset,
      gestureHeadRoll: pose.headRollOffset,
      gestureHeadNod: pose.headNodOffset,
      gesturePupilX: pose.pupilOffsetX,
      gesturePupilY: pose.pupilOffsetY,
      gestureGlanceSide: pose.glanceSide,
    };
  }
}
