import * as THREE from 'three';
import { CommunicationState, PresentationMode } from '../types';
import { RobotRigHandles } from '../3d/Robot3DModel';
import { GestureEnvelope } from './SpeechGestureSynchronizer';

export interface PresenterGestureInput {
  dt: number;
  elapsed: number;
  mode: PresentationMode;
  faceState: CommunicationState;
  presenterPosture: 'neutral' | 'presenting' | 'listening' | 'paused';
  gazeBiasX: number;
  envelope: GestureEnvelope;
  reducedMotion: boolean;
}

/**
 * Articulates the 3D robot's torso, shoulders, elbows, and open-palm wrists with
 * physically coherent presenter posture, keeping arms relaxed & neutral during
 * conversation and listening.
 */
export class PresenterGestureController {
  update(rig: RobotRigHandles, input: PresenterGestureInput): void {
    const {
      dt,
      elapsed,
      mode,
      faceState,
      presenterPosture,
      gazeBiasX,
      envelope,
      reducedMotion,
    } = input;

    const dampLambda = reducedMotion ? 18 : 7.2;

    // Gentle living breath
    const breathPhase = reducedMotion ? 0 : Math.sin(elapsed * 1.4);
    const breathLift = breathPhase * 0.0042;

    // Torso lean & subtle orientation toward active presentation side
    let targetTorsoPitch = 0;
    let targetTorsoYaw = 0;
    if (faceState === 'listening') {
      targetTorsoPitch = 0.038;
    } else if (mode === 'intelligence' && presenterPosture === 'presenting') {
      targetTorsoPitch = -0.014 + envelope.beatIntensity * 0.018;
      const sideYaw =
        envelope.activeSide === 'left'
          ? -0.065
          : envelope.activeSide === 'right'
          ? 0.065
          : 0;
      targetTorsoYaw =
        sideYaw * (0.4 + envelope.beatIntensity * 0.6) +
        THREE.MathUtils.clamp(gazeBiasX * 0.008, -0.04, 0.04);
    }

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

    // Relaxed neutral baseline pose (Companion mode, Listening, Paused, Resting)
    const restSway = reducedMotion ? 0 : Math.sin(elapsed * 1.05) * 0.012;
    let leftShoulderX = -0.02 + restSway;
    let leftShoulderZ = 0.16 + breathPhase * 0.008;
    let leftElbowX = -0.17;
    let leftWristX = -0.04;
    let leftWristZ = 0.06;
    let leftWristY = 0.05;

    let rightShoulderX = -0.02 - restSway;
    let rightShoulderZ = -0.16 - breathPhase * 0.008;
    let rightElbowX = -0.17;
    let rightWristX = -0.04;
    let rightWristZ = -0.06;
    let rightWristY = -0.05;

    if (mode === 'intelligence') {
      if (presenterPosture === 'paused') {
        leftShoulderX = -0.04;
        leftShoulderZ = 0.14;
        leftElbowX = -0.22;
        rightShoulderX = -0.04;
        rightShoulderZ = -0.14;
        rightElbowX = -0.22;
      } else if (presenterPosture === 'listening' || faceState === 'listening') {
        leftShoulderX = 0.03;
        leftShoulderZ = 0.15;
        leftElbowX = -0.24;
        rightShoulderX = 0.03;
        rightShoulderZ = -0.15;
        rightElbowX = -0.24;
      } else {
        const beat = envelope.beatIntensity;
        const isCompareSplit = envelope.style === 'compare_split';
        const isDataIndicate = envelope.style === 'data_indicate';

        if (isCompareSplit) {
          // Balanced bilateral comparison framing, accentuating active side
          const leftWeight = envelope.activeSide === 'left' ? 0.55 + beat * 0.45 : 0.25 + beat * 0.25;
          const rightWeight = envelope.activeSide === 'right' ? 0.55 + beat * 0.45 : 0.25 + beat * 0.25;

          leftShoulderX = -0.12 - leftWeight * 0.24;
          leftShoulderZ = 0.19 + leftWeight * 0.14;
          leftElbowX = -0.34 - leftWeight * 0.44;
          leftWristX = 0.14 * leftWeight;
          leftWristY = 0.42 * leftWeight;
          leftWristZ = 0.16 * leftWeight;

          rightShoulderX = -0.12 - rightWeight * 0.24;
          rightShoulderZ = -0.19 - rightWeight * 0.14;
          rightElbowX = -0.34 - rightWeight * 0.44;
          rightWristX = 0.14 * rightWeight;
          rightWristY = -0.42 * rightWeight;
          rightWristZ = -0.16 * rightWeight;
        } else if (envelope.activeSide === 'left') {
          // Coherent open-palm left presentation gesture toward left spatial panel
          const lift = 0.22 + beat * 0.52;
          leftShoulderX = -0.16 - lift * 0.34;
          leftShoulderZ = 0.2 + lift * 0.16;
          leftElbowX = -0.38 - lift * 0.56;
          leftWristX = 0.16 * lift;
          leftWristY = 0.54 * lift; // palm turns gracefully upward & outward
          leftWristZ = 0.18 * lift;

          // Supporting opposite arm stays grounded & balanced
          rightShoulderX = -0.08;
          rightShoulderZ = -0.17;
          rightElbowX = -0.28;
          rightWristY = -0.12;
        } else {
          // Coherent open-palm right presentation gesture toward News / Chart / Research card
          const lift = 0.22 + beat * (isDataIndicate ? 0.56 : 0.5);
          rightShoulderX = -0.16 - lift * 0.36;
          rightShoulderZ = -0.2 - lift * 0.18;
          rightElbowX = -0.38 - lift * 0.58;
          rightWristX = (isDataIndicate ? 0.22 : 0.16) * lift;
          rightWristY = -(isDataIndicate ? 0.62 : 0.52) * lift;
          rightWristZ = -0.18 * lift;

          // Supporting left arm stays grounded & composed
          leftShoulderX = -0.08;
          leftShoulderZ = 0.17;
          leftElbowX = -0.28;
          leftWristY = 0.12;
        }
      }
    }

    // Apply smooth critically damped interpolation across all arm & wrist joints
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
  }
}
