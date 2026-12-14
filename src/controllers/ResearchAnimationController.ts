import * as THREE from 'three';
import {
  CommunicationState,
  PresentationFocusTarget,
  PresentationMode,
  ResearchPhase,
} from '../types';
import { RobotRigHandles } from '../3d/Robot3DModel';
import { GestureEnvelope } from './SpeechGestureSynchronizer';
import {
  ArmPoseSolution,
  GestureToDataController,
  ResearchGesturePrimitive,
} from './GestureToDataController';

export interface ResearchAnimationInput {
  dt: number;
  elapsed: number;
  mode: PresentationMode;
  researchPhase: ResearchPhase;
  faceState: CommunicationState;
  isSpeaking: boolean;
  presenterPosture: 'neutral' | 'presenting' | 'listening' | 'paused';
  focus: PresentationFocusTarget;
  envelope: GestureEnvelope;
  targetWorldPos: THREE.Vector3;
  reducedMotion: boolean;
}

export interface ResearchAnimationResult {
  handWorldPos: THREE.Vector3;
  handTetherActive: boolean;
  researchGlanceSide: 'left' | 'right' | 'center';
}

/**
 * Coordinates purposeful Tony Stark-style laboratory choreography:
 * - Examining & organizing holographic sources/panels during investigation & analysis
 * - Returning eyes & posture directly to the user while presenting key findings
 * - Instant graceful return to neutral stance upon interruption or State A close-up
 */
export class ResearchAnimationController {
  private gestureToData = new GestureToDataController();
  private handWorldProbe = new THREE.Vector3();

  private resolvePrimitive(input: ResearchAnimationInput): ResearchGesturePrimitive {
    const {
      mode,
      researchPhase,
      faceState,
      isSpeaking,
      presenterPosture,
      focus,
      envelope,
    } = input;

    if (
      faceState === 'listening' ||
      presenterPosture === 'listening' ||
      presenterPosture === 'paused'
    ) {
      return 'relaxed';
    }

    if (
      mode === 'companion' &&
      (researchPhase === 'idle' || researchPhase === 'followup')
    ) {
      return 'relaxed';
    }

    if (researchPhase === 'understanding') {
      return 'summon_sweep';
    }
    if (researchPhase === 'investigation') {
      return 'examine_select';
    }
    if (researchPhase === 'analysis') {
      return 'connect_compare';
    }

    if (focus.gestureIntent === 'point' || envelope.style === 'data_indicate') {
      return 'point_finding';
    }
    if (focus.gestureIntent === 'connect' || envelope.style === 'compare_split') {
      return 'connect_compare';
    }
    if (focus.gestureIntent === 'examine' && !isSpeaking) {
      return 'examine_select';
    }
    if (isSpeaking || presenterPosture === 'presenting') {
      return 'open_present';
    }

    return 'relaxed';
  }

  update(
    rig: RobotRigHandles,
    input: ResearchAnimationInput
  ): ResearchAnimationResult {
    const {
      dt,
      elapsed,
      mode,
      researchPhase,
      faceState,
      isSpeaking,
      focus,
      envelope,
      targetWorldPos,
      reducedMotion,
    } = input;

    const primitive = this.resolvePrimitive(input);
    const breathPhase = reducedMotion ? 0 : Math.sin(elapsed * 1.4);
    const breathLift = breathPhase * 0.0042;

    const pose: ArmPoseSolution = this.gestureToData.solve({
      targetWorldPos,
      focus,
      primitive,
      beatIntensity:
        researchPhase === 'investigation' || researchPhase === 'analysis'
          ? Math.max(envelope.beatIntensity, 0.55)
          : envelope.beatIntensity,
      breathPhase,
      elapsed,
      reducedMotion,
    });

    const isInterruptOrListen = faceState === 'listening';
    const dampLambda = reducedMotion ? 20 : isInterruptOrListen ? 12 : 6.8;

    const targetTorsoPitch = isInterruptOrListen ? 0.038 : pose.torsoPitch;
    const targetTorsoYaw = isInterruptOrListen ? 0 : pose.torsoYaw;

    rig.torsoGroup.position.y = THREE.MathUtils.damp(
      rig.torsoGroup.position.y,
      breathLift,
      dampLambda,
      dt
    );
    rig.torsoGroup.rotation.x = THREE.MathUtils.damp(
      rig.torsoGroup.rotation.x,
      targetTorsoPitch,
      dampLambda,
      dt
    );
    rig.torsoGroup.rotation.y = THREE.MathUtils.damp(
      rig.torsoGroup.rotation.y,
      targetTorsoYaw,
      dampLambda,
      dt
    );

    rig.leftShoulderPivot.rotation.x = THREE.MathUtils.damp(
      rig.leftShoulderPivot.rotation.x,
      pose.leftShoulderX,
      dampLambda,
      dt
    );
    rig.leftShoulderPivot.rotation.z = THREE.MathUtils.damp(
      rig.leftShoulderPivot.rotation.z,
      pose.leftShoulderZ,
      dampLambda,
      dt
    );
    rig.leftElbowPivot.rotation.x = THREE.MathUtils.damp(
      rig.leftElbowPivot.rotation.x,
      pose.leftElbowX,
      dampLambda,
      dt
    );
    rig.leftWristPivot.rotation.x = THREE.MathUtils.damp(
      rig.leftWristPivot.rotation.x,
      pose.leftWristX,
      dampLambda,
      dt
    );
    rig.leftWristPivot.rotation.y = THREE.MathUtils.damp(
      rig.leftWristPivot.rotation.y,
      pose.leftWristY,
      dampLambda,
      dt
    );
    rig.leftWristPivot.rotation.z = THREE.MathUtils.damp(
      rig.leftWristPivot.rotation.z,
      pose.leftWristZ,
      dampLambda,
      dt
    );

    rig.rightShoulderPivot.rotation.x = THREE.MathUtils.damp(
      rig.rightShoulderPivot.rotation.x,
      pose.rightShoulderX,
      dampLambda,
      dt
    );
    rig.rightShoulderPivot.rotation.z = THREE.MathUtils.damp(
      rig.rightShoulderPivot.rotation.z,
      pose.rightShoulderZ,
      dampLambda,
      dt
    );
    rig.rightElbowPivot.rotation.x = THREE.MathUtils.damp(
      rig.rightElbowPivot.rotation.x,
      pose.rightElbowX,
      dampLambda,
      dt
    );
    rig.rightWristPivot.rotation.x = THREE.MathUtils.damp(
      rig.rightWristPivot.rotation.x,
      pose.rightWristX,
      dampLambda,
      dt
    );
    rig.rightWristPivot.rotation.y = THREE.MathUtils.damp(
      rig.rightWristPivot.rotation.y,
      pose.rightWristY,
      dampLambda,
      dt
    );
    rig.rightWristPivot.rotation.z = THREE.MathUtils.damp(
      rig.rightWristPivot.rotation.z,
      pose.rightWristZ,
      dampLambda,
      dt
    );

    // Sample active wrist world coordinate for 3D investigation tether arc
    if (pose.activeHandSide === 'left') {
      rig.leftWristPivot.getWorldPosition(this.handWorldProbe);
    } else {
      rig.rightWristPivot.getWorldPosition(this.handWorldProbe);
    }

    const handTetherActive =
      (mode === 'intelligence' || researchPhase !== 'idle') &&
      !isInterruptOrListen &&
      (primitive === 'examine_select' ||
        primitive === 'point_finding' ||
        primitive === 'summon_sweep') &&
      pose.activeHandSide !== 'none';

    const researchGlanceSide: 'left' | 'right' | 'center' =
      (researchPhase === 'investigation' || researchPhase === 'analysis') &&
      !isInterruptOrListen &&
      !isSpeaking
        ? focus.side === 'center'
          ? 'right'
          : focus.side
        : 'center';

    return {
      handWorldPos: this.handWorldProbe,
      handTetherActive,
      researchGlanceSide,
    };
  }
}
