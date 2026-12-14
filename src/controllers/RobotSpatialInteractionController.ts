import * as THREE from 'three';
import {
  CommunicationState,
  ExpressionBlend,
  PresentationFocusTarget,
  PresentationMode,
  ResearchPhase,
} from '../types';
import { RobotRigHandles } from '../3d/Robot3DModel';
import { GestureEnvelope } from './SpeechGestureSynchronizer';
import { ResearchGesturePrimitive } from './GestureToDataController';

export interface RobotSpatialInput {
  dt: number;
  elapsed: number;
  mode: PresentationMode;
  researchPhase: ResearchPhase;
  faceState: CommunicationState;
  expressionBlend?: ExpressionBlend;
  isSpeaking: boolean;
  presenterPosture: 'neutral' | 'presenting' | 'listening' | 'paused';
  focus: PresentationFocusTarget;
  envelope: GestureEnvelope;
  targetWorldPos: THREE.Vector3;
  secondaryTargetWorldPos?: THREE.Vector3 | null;
  hasActive3DSelection: boolean;
  isComparingObjects: boolean;
  reducedMotion: boolean;
}

export interface RobotSpatialResult {
  handWorldPos: THREE.Vector3;
  handTetherActive: boolean;
  researchGlanceSide: 'left' | 'right' | 'center';
}

/**
 * Computes physically coherent 3D world-space shoulder, elbow, wrist, and torso
 * kinematics toward real 3D scene coordinates (dragged panels, chart bars, diagram nodes,
 * and Explainer model sub-parts), smoothly returning to relaxed direct eye contact when finished.
 */
export class RobotSpatialInteractionController {
  private dirVec = new THREE.Vector3();
  private handWorldProbe = new THREE.Vector3();

  private resolvePrimitive(input: RobotSpatialInput): ResearchGesturePrimitive {
    const {
      mode,
      researchPhase,
      faceState,
      isSpeaking,
      presenterPosture,
      focus,
      envelope,
      hasActive3DSelection,
      isComparingObjects,
    } = input;

    if (
      faceState === 'listening' ||
      presenterPosture === 'listening' ||
      presenterPosture === 'paused'
    ) {
      return 'relaxed';
    }

    if (envelope.style === 'greeting' && isSpeaking) {
      return 'greeting_wave';
    }

    if (faceState === 'thinking' && mode === 'companion' && researchPhase === 'idle') {
      return 'thinking_poise';
    }

    if (envelope.style === 'emphasize' && envelope.beatIntensity > 0.12 && isSpeaking) {
      return 'emphasize_hold';
    }

    if (
      mode === 'companion' &&
      (researchPhase === 'idle' || researchPhase === 'followup')
    ) {
      return 'relaxed';
    }

    if (isComparingObjects) return 'connect_compare';
    if (researchPhase === 'understanding') return 'summon_sweep';
    if (researchPhase === 'investigation') return 'examine_select';
    if (researchPhase === 'analysis') return 'connect_compare';

    if (hasActive3DSelection || focus.gestureIntent === 'point' || envelope.style === 'data_indicate') {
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

  update(rig: RobotRigHandles, input: RobotSpatialInput): RobotSpatialResult {
    const {
      dt,
      elapsed,
      mode,
      researchPhase,
      faceState,
      expressionBlend,
      isSpeaking,
      focus,
      envelope,
      targetWorldPos,
      hasActive3DSelection,
      reducedMotion,
    } = input;

    const primitive = this.resolvePrimitive(input);
    const breathPhase = reducedMotion ? 0 : Math.sin(elapsed * 1.4);
    const breathLift = breathPhase * 0.0042;
    const restSway = reducedMotion ? 0 : Math.sin(elapsed * 1.05) * 0.012;

    const exprEmotion = expressionBlend?.primary || 'neutral';
    const isCompanion = mode === 'companion' && researchPhase === 'idle';
    const excitedLift =
      isCompanion && (exprEmotion === 'excited' || exprEmotion === 'amused') && !reducedMotion
        ? 0.018
        : 0;
    const curiousLean =
      isCompanion && (exprEmotion === 'curious' || exprEmotion === 'confused')
        ? 0.022
        : 0;
    const surpriseBack =
      isCompanion && exprEmotion === 'surprised'
        ? -0.028
        : 0;
    const chucklePulse =
      isCompanion && exprEmotion === 'amused' && isSpeaking && !reducedMotion
        ? Math.sin(elapsed * 7.2) * 0.003
        : 0;

    let leftShoulderX = -0.02 + restSway - excitedLift;
    let leftShoulderZ = 0.16 + breathPhase * 0.008 + excitedLift * 0.5;
    let leftElbowX = -0.17 - excitedLift * 1.4;
    let leftWristX = -0.04;
    let leftWristY = 0.05;
    let leftWristZ = 0.06;

    let rightShoulderX = -0.02 - restSway - excitedLift;
    let rightShoulderZ = -0.16 - breathPhase * 0.008 - excitedLift * 0.5;
    let rightElbowX = -0.17 - excitedLift * 1.4;
    let rightWristX = -0.04;
    let rightWristY = -0.05;
    let rightWristZ = -0.06;

    let torsoYaw = exprEmotion === 'curious' && isCompanion ? 0.028 : 0;
    let torsoPitch = curiousLean + surpriseBack;
    let activeHandSide: 'left' | 'right' | 'both' | 'none' = 'none';

    if (primitive === 'greeting_wave') {
      const wave = reducedMotion ? 0 : Math.sin(elapsed * 5.2) * 0.13 * envelope.beatIntensity;
      rightShoulderX = -0.54 * envelope.beatIntensity - 0.06;
      rightShoulderZ = -0.46 + wave * 0.3;
      rightElbowX = -0.84 * envelope.beatIntensity - 0.16 + wave * 0.24;
      rightWristY = -0.22;
      rightWristZ = -0.14 + wave * 0.32;
      torsoYaw = -0.03;
      torsoPitch = -0.018;
      activeHandSide = 'right';
    } else if (primitive === 'thinking_poise') {
      const drift = reducedMotion ? 0 : Math.sin(elapsed * 1.2) * 0.018;
      rightShoulderX = -0.2 + drift;
      rightShoulderZ = -0.23;
      rightElbowX = -0.58;
      rightWristX = 0.1;
      rightWristY = -0.28;
      torsoYaw = 0.035;
      torsoPitch = 0.018;
      activeHandSide = 'right';
    } else if (primitive === 'emphasize_hold') {
      const lift = 0.34 + Math.max(envelope.beatIntensity, envelope.emphasisHold) * 0.48;
      leftShoulderX = -0.22 - lift * 0.24;
      leftShoulderZ = 0.22 + lift * 0.11;
      leftElbowX = -0.48 - lift * 0.32;
      leftWristX = 0.18 * lift;
      leftWristY = 0.44 * lift;

      rightShoulderX = -0.22 - lift * 0.24;
      rightShoulderZ = -(0.22 + lift * 0.11);
      rightElbowX = -0.48 - lift * 0.32;
      rightWristX = 0.18 * lift;
      rightWristY = -0.44 * lift;

      torsoPitch = -0.024;
      activeHandSide = 'both';
    } else if (primitive !== 'relaxed') {
      // Derive true 3D side & directional vector from shared world coordinates
      const targetSide: 'left' | 'right' =
        targetWorldPos.x < -0.08
          ? 'left'
          : targetWorldPos.x > 0.08
          ? 'right'
          : focus.side === 'left'
          ? 'left'
          : 'right';

      const shoulderOriginX = targetSide === 'left' ? -0.285 : 0.285;
      this.dirVec
        .set(
          targetWorldPos.x - shoulderOriginX,
          targetWorldPos.y - 0.825,
          targetWorldPos.z - 0.01
        )
        .normalize();

      // Elevation & lateral spread derived directly from real 3D vector
      const elevAngle = THREE.MathUtils.clamp(this.dirVec.y * 0.62, -0.24, 0.56);
      const outSpread = THREE.MathUtils.clamp(Math.abs(this.dirVec.x) * 0.48, 0.16, 0.52);
      const torsoTurn = THREE.MathUtils.clamp(
        Math.atan2(targetWorldPos.x, Math.max(0.65, 1.3 + targetWorldPos.z)) * 0.34,
        -0.28,
        0.28
      );
      const beat = Math.max(
        envelope.beatIntensity,
        researchPhase === 'investigation' || researchPhase === 'analysis' ? 0.55 : 0.35
      );
      const subtleScan = reducedMotion ? 0 : Math.sin(elapsed * 1.65) * 0.03;

      if (primitive === 'connect_compare') {
        const w = 0.48 + beat * 0.42;
        const sway = reducedMotion ? 0 : Math.sin(elapsed * 1.45) * 0.04;
        const secPos = input.secondaryTargetWorldPos;
        const splitBias =
          secPos && secPos.x !== targetWorldPos.x
            ? THREE.MathUtils.clamp((secPos.x - targetWorldPos.x) * 0.14, -0.22, 0.22)
            : 0;

        leftShoulderX = -0.24 - w * 0.28 + sway;
        leftShoulderZ = 0.22 + w * 0.18;
        leftElbowX = -0.44 - w * 0.42;
        leftWristX = 0.16 * w;
        leftWristY = 0.44 * w;
        leftWristZ = 0.16 * w;

        rightShoulderX = -0.24 - w * 0.28 - sway;
        rightShoulderZ = -(0.22 + w * 0.18);
        rightElbowX = -0.44 - w * 0.42;
        rightWristX = 0.16 * w;
        rightWristY = -0.44 * w;
        rightWristZ = -0.16 * w;

        torsoYaw = sway * 1.05 + splitBias * 0.45;
        torsoPitch = -0.018;
        activeHandSide = 'both';
      } else if (primitive === 'point_finding' || primitive === 'examine_select') {
        const reachWeight = primitive === 'point_finding' ? 0.52 + beat * 0.36 : 0.58 + beat * 0.28;
        if (targetSide === 'left') {
          leftShoulderX = -0.36 - elevAngle * 0.72 - reachWeight * 0.34 + subtleScan;
          leftShoulderZ = 0.22 + outSpread * 0.68;
          leftElbowX = -0.42 - reachWeight * 0.34;
          leftWristX = 0.22 * reachWeight;
          leftWristY = 0.52 * reachWeight;
          leftWristZ = 0.18 * reachWeight;

          rightShoulderX = -0.08;
          rightElbowX = -0.26;
          activeHandSide = 'left';
        } else {
          rightShoulderX = -0.36 - elevAngle * 0.72 - reachWeight * 0.34 - subtleScan;
          rightShoulderZ = -(0.22 + outSpread * 0.68);
          rightElbowX = -0.42 - reachWeight * 0.34;
          rightWristX = 0.22 * reachWeight;
          rightWristY = -0.52 * reachWeight;
          rightWristZ = -0.18 * reachWeight;

          leftShoulderX = -0.08;
          leftElbowX = -0.26;
          activeHandSide = 'right';
        }
        torsoYaw = torsoTurn;
        torsoPitch = THREE.MathUtils.clamp(-elevAngle * 0.08, -0.05, 0.03);
      } else if (primitive === 'summon_sweep') {
        const lift = 0.42 + beat * 0.38;
        if (targetSide === 'left') {
          leftShoulderX = -0.34 - lift * 0.32 - elevAngle * 0.45;
          leftShoulderZ = 0.22 + outSpread * 0.55;
          leftElbowX = -0.52 - lift * 0.36;
          leftWristX = 0.18 * lift;
          leftWristY = 0.42 * lift;
          leftWristZ = 0.16 * lift;
          activeHandSide = 'left';
        } else {
          rightShoulderX = -0.34 - lift * 0.32 - elevAngle * 0.45;
          rightShoulderZ = -(0.22 + outSpread * 0.55);
          rightElbowX = -0.52 - lift * 0.36;
          rightWristX = 0.18 * lift;
          rightWristY = -0.42 * lift;
          rightWristZ = -0.16 * lift;
          activeHandSide = 'right';
        }
        torsoYaw = torsoTurn * 0.85;
        torsoPitch = -0.025;
      } else {
        // open_present oriented slightly toward the active 3D object while addressing user
        const lift = 0.26 + beat * 0.48;
        if (targetSide === 'left') {
          leftShoulderX = -0.18 - lift * 0.32 - elevAngle * 0.25;
          leftShoulderZ = 0.2 + outSpread * 0.42;
          leftElbowX = -0.38 - lift * 0.5;
          leftWristX = 0.16 * lift;
          leftWristY = 0.52 * lift;
          leftWristZ = 0.16 * lift;
          activeHandSide = 'left';

          rightShoulderX = -0.08;
          rightShoulderZ = -0.17;
          rightElbowX = -0.28;
          rightWristY = -0.12;
        } else {
          rightShoulderX = -0.18 - lift * 0.32 - elevAngle * 0.25;
          rightShoulderZ = -(0.2 + outSpread * 0.42);
          rightElbowX = -0.38 - lift * 0.5;
          rightWristX = 0.16 * lift;
          rightWristY = -0.52 * lift;
          rightWristZ = -0.16 * lift;
          activeHandSide = 'right';

          leftShoulderX = -0.08;
          leftShoulderZ = 0.17;
          leftElbowX = -0.28;
          leftWristY = 0.12;
        }
        torsoYaw = torsoTurn * 0.55;
        torsoPitch = -0.012 + beat * 0.014;
      }
    }

    const isInterruptOrListen = faceState === 'listening';
    const dampLambda = reducedMotion ? 20 : isInterruptOrListen ? 12 : 7.0;

    rig.torsoGroup.position.y = THREE.MathUtils.damp(
      rig.torsoGroup.position.y,
      breathLift + chucklePulse,
      dampLambda,
      dt
    );
    rig.torsoGroup.rotation.x = THREE.MathUtils.damp(
      rig.torsoGroup.rotation.x,
      isInterruptOrListen ? 0.038 : torsoPitch,
      dampLambda,
      dt
    );
    rig.torsoGroup.rotation.y = THREE.MathUtils.damp(
      rig.torsoGroup.rotation.y,
      isInterruptOrListen ? 0 : torsoYaw,
      dampLambda,
      dt
    );

    rig.leftShoulderPivot.rotation.x = THREE.MathUtils.damp(
      rig.leftShoulderPivot.rotation.x,
      leftShoulderX,
      dampLambda,
      dt
    );
    rig.leftShoulderPivot.rotation.z = THREE.MathUtils.damp(
      rig.leftShoulderPivot.rotation.z,
      leftShoulderZ,
      dampLambda,
      dt
    );
    rig.leftElbowPivot.rotation.x = THREE.MathUtils.damp(
      rig.leftElbowPivot.rotation.x,
      leftElbowX,
      dampLambda,
      dt
    );
    rig.leftWristPivot.rotation.x = THREE.MathUtils.damp(
      rig.leftWristPivot.rotation.x,
      leftWristX,
      dampLambda,
      dt
    );
    rig.leftWristPivot.rotation.y = THREE.MathUtils.damp(
      rig.leftWristPivot.rotation.y,
      leftWristY,
      dampLambda,
      dt
    );
    rig.leftWristPivot.rotation.z = THREE.MathUtils.damp(
      rig.leftWristPivot.rotation.z,
      leftWristZ,
      dampLambda,
      dt
    );

    rig.rightShoulderPivot.rotation.x = THREE.MathUtils.damp(
      rig.rightShoulderPivot.rotation.x,
      rightShoulderX,
      dampLambda,
      dt
    );
    rig.rightShoulderPivot.rotation.z = THREE.MathUtils.damp(
      rig.rightShoulderPivot.rotation.z,
      rightShoulderZ,
      dampLambda,
      dt
    );
    rig.rightElbowPivot.rotation.x = THREE.MathUtils.damp(
      rig.rightElbowPivot.rotation.x,
      rightElbowX,
      dampLambda,
      dt
    );
    rig.rightWristPivot.rotation.x = THREE.MathUtils.damp(
      rig.rightWristPivot.rotation.x,
      rightWristX,
      dampLambda,
      dt
    );
    rig.rightWristPivot.rotation.y = THREE.MathUtils.damp(
      rig.rightWristPivot.rotation.y,
      rightWristY,
      dampLambda,
      dt
    );
    rig.rightWristPivot.rotation.z = THREE.MathUtils.damp(
      rig.rightWristPivot.rotation.z,
      rightWristZ,
      dampLambda,
      dt
    );

    if (activeHandSide === 'left') {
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
      activeHandSide !== 'none';

    const researchGlanceSide: 'left' | 'right' | 'center' =
      (hasActive3DSelection ||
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
    };
  }
}
