import * as THREE from 'three';
import { PresentationFocusTarget } from '../types';

export type ResearchGesturePrimitive =
  | 'relaxed'
  | 'greeting_wave'
  | 'thinking_poise'
  | 'emphasize_hold'
  | 'summon_sweep'
  | 'examine_select'
  | 'connect_compare'
  | 'point_finding'
  | 'open_present';

export interface ArmPoseSolution {
  leftShoulderX: number;
  leftShoulderZ: number;
  leftElbowX: number;
  leftWristX: number;
  leftWristY: number;
  leftWristZ: number;
  rightShoulderX: number;
  rightShoulderZ: number;
  rightElbowX: number;
  rightWristX: number;
  rightWristY: number;
  rightWristZ: number;
  torsoYaw: number;
  torsoPitch: number;
  activeHandSide: 'left' | 'right' | 'both' | 'none';
}

/**
 * Translates a 3D spatial panel target position + semantic gesture intent into
 * physically grounded shoulder, elbow, wrist, and torso angles so the robot's
 * hands genuinely reference real floating data rather than waving blindly.
 */
export class GestureToDataController {
  private dirVec = new THREE.Vector3();

  solve(params: {
    targetWorldPos: THREE.Vector3;
    focus: PresentationFocusTarget;
    primitive: ResearchGesturePrimitive;
    beatIntensity: number;
    breathPhase: number;
    elapsed: number;
    reducedMotion: boolean;
  }): ArmPoseSolution {
    const {
      targetWorldPos,
      focus,
      primitive,
      beatIntensity,
      breathPhase,
      elapsed,
      reducedMotion,
    } = params;

    const restSway = reducedMotion ? 0 : Math.sin(elapsed * 1.05) * 0.012;
    const pose: ArmPoseSolution = {
      leftShoulderX: -0.02 + restSway,
      leftShoulderZ: 0.16 + breathPhase * 0.008,
      leftElbowX: -0.17,
      leftWristX: -0.04,
      leftWristY: 0.05,
      leftWristZ: 0.06,
      rightShoulderX: -0.02 - restSway,
      rightShoulderZ: -0.16 - breathPhase * 0.008,
      rightElbowX: -0.17,
      rightWristX: -0.04,
      rightWristY: -0.05,
      rightWristZ: -0.06,
      torsoYaw: 0,
      torsoPitch: 0,
      activeHandSide: 'none',
    };

    if (primitive === 'relaxed') {
      return pose;
    }

    if (primitive === 'greeting_wave') {
      const wave = reducedMotion ? 0 : Math.sin(elapsed * 5.2) * 0.14;
      pose.rightShoulderX = -0.58;
      pose.rightShoulderZ = -0.54 + wave * 0.35;
      pose.rightElbowX = -0.92 + wave * 0.28;
      pose.rightWristY = -0.24;
      pose.rightWristZ = -0.16 + wave * 0.35;
      pose.torsoYaw = -0.03;
      pose.torsoPitch = -0.02;
      pose.activeHandSide = 'right';
      return pose;
    }

    if (primitive === 'thinking_poise') {
      pose.rightShoulderX = -0.22;
      pose.rightShoulderZ = -0.24;
      pose.rightElbowX = -0.62;
      pose.rightWristX = 0.12;
      pose.rightWristY = -0.32;
      pose.torsoYaw = 0.04;
      pose.torsoPitch = 0.02;
      pose.activeHandSide = 'right';
      return pose;
    }

    if (primitive === 'emphasize_hold') {
      const lift = 0.42 + beatIntensity * 0.46;
      pose.leftShoulderX = -0.24 - lift * 0.24;
      pose.leftShoulderZ = 0.22 + lift * 0.12;
      pose.leftElbowX = -0.5 - lift * 0.34;
      pose.leftWristX = 0.18 * lift;
      pose.leftWristY = 0.48 * lift;
      pose.rightShoulderX = -0.24 - lift * 0.24;
      pose.rightShoulderZ = -(0.22 + lift * 0.12);
      pose.rightElbowX = -0.5 - lift * 0.34;
      pose.rightWristX = 0.18 * lift;
      pose.rightWristY = -0.48 * lift;
      pose.torsoPitch = -0.022;
      pose.activeHandSide = 'both';
      return pose;
    }

    // Compute normalized bearing toward target holographic anchor
    const side =
      focus.side === 'center'
        ? targetWorldPos.x < -0.05
          ? 'left'
          : 'right'
        : focus.side;
    const shoulderOriginX = side === 'left' ? -0.285 : 0.285;
    this.dirVec
      .set(
        targetWorldPos.x - shoulderOriginX,
        targetWorldPos.y - 0.825,
        targetWorldPos.z - 0.01
      )
      .normalize();

    const heightOffset = THREE.MathUtils.clamp(this.dirVec.y * 0.35, -0.15, 0.28);
    const outSpread = THREE.MathUtils.clamp(Math.abs(this.dirVec.x) * 0.32, 0.14, 0.34);
    const subtleScan = reducedMotion ? 0 : Math.sin(elapsed * 1.7) * 0.035;

    if (primitive === 'summon_sweep') {
      const lift = 0.42 + beatIntensity * 0.38;
      if (side === 'left') {
        pose.leftShoulderX = -0.34 - lift * 0.32 - heightOffset;
        pose.leftShoulderZ = 0.22 + outSpread * 0.55;
        pose.leftElbowX = -0.52 - lift * 0.38;
        pose.leftWristX = 0.18 * lift;
        pose.leftWristY = 0.42 * lift;
        pose.leftWristZ = 0.16 * lift;
        pose.torsoYaw = -0.14;
        pose.activeHandSide = 'left';
      } else {
        pose.rightShoulderX = -0.34 - lift * 0.32 - heightOffset;
        pose.rightShoulderZ = -(0.22 + outSpread * 0.55);
        pose.rightElbowX = -0.52 - lift * 0.38;
        pose.rightWristX = 0.18 * lift;
        pose.rightWristY = -0.42 * lift;
        pose.rightWristZ = -0.16 * lift;
        pose.torsoYaw = 0.14;
        pose.activeHandSide = 'right';
      }
      pose.torsoPitch = -0.025;
      return pose;
    }

    if (primitive === 'examine_select') {
      const lift = 0.56 + beatIntensity * 0.32;
      if (side === 'left') {
        pose.leftShoulderX = -0.48 - heightOffset * 0.7 + subtleScan;
        pose.leftShoulderZ = 0.24 + outSpread * 0.65;
        pose.leftElbowX = -0.68 - lift * 0.24;
        pose.leftWristX = 0.22;
        pose.leftWristY = 0.32;
        pose.leftWristZ = 0.14;
        pose.torsoYaw = -0.22;
        pose.activeHandSide = 'left';

        pose.rightShoulderX = -0.1;
        pose.rightElbowX = -0.32;
      } else {
        pose.rightShoulderX = -0.48 - heightOffset * 0.7 - subtleScan;
        pose.rightShoulderZ = -(0.24 + outSpread * 0.65);
        pose.rightElbowX = -0.68 - lift * 0.24;
        pose.rightWristX = 0.22;
        pose.rightWristY = -0.32;
        pose.rightWristZ = -0.14;
        pose.torsoYaw = 0.22;
        pose.activeHandSide = 'right';

        pose.leftShoulderX = -0.1;
        pose.leftElbowX = -0.32;
      }
      pose.torsoPitch = -0.02;
      return pose;
    }

    if (primitive === 'connect_compare') {
      const w = 0.45 + beatIntensity * 0.45;
      const sway = reducedMotion ? 0 : Math.sin(elapsed * 1.45) * 0.04;
      pose.leftShoulderX = -0.22 - w * 0.28 + sway;
      pose.leftShoulderZ = 0.2 + w * 0.18;
      pose.leftElbowX = -0.42 - w * 0.44;
      pose.leftWristX = 0.16 * w;
      pose.leftWristY = 0.46 * w;
      pose.leftWristZ = 0.18 * w;

      pose.rightShoulderX = -0.22 - w * 0.28 - sway;
      pose.rightShoulderZ = -(0.2 + w * 0.18);
      pose.rightElbowX = -0.42 - w * 0.44;
      pose.rightWristX = 0.16 * w;
      pose.rightWristY = -0.46 * w;
      pose.rightWristZ = -0.18 * w;

      pose.torsoYaw = sway * 1.1;
      pose.torsoPitch = -0.018;
      pose.activeHandSide = 'both';
      return pose;
    }

    if (primitive === 'point_finding') {
      const lift = 0.36 + beatIntensity * 0.52;
      if (side === 'left') {
        pose.leftShoulderX = -0.28 - lift * 0.44 - heightOffset * 0.5;
        pose.leftShoulderZ = 0.22 + outSpread * 0.58;
        pose.leftElbowX = -0.36 - lift * 0.38;
        pose.leftWristX = 0.24 * lift;
        pose.leftWristY = 0.58 * lift;
        pose.leftWristZ = 0.2 * lift;
        pose.torsoYaw = -0.09;
        pose.activeHandSide = 'left';

        pose.rightShoulderX = -0.08;
        pose.rightElbowX = -0.26;
      } else {
        pose.rightShoulderX = -0.28 - lift * 0.44 - heightOffset * 0.5;
        pose.rightShoulderZ = -(0.22 + outSpread * 0.58);
        pose.rightElbowX = -0.36 - lift * 0.38;
        pose.rightWristX = 0.24 * lift;
        pose.rightWristY = -0.58 * lift;
        pose.rightWristZ = -0.2 * lift;
        pose.torsoYaw = 0.09;
        pose.activeHandSide = 'right';

        pose.leftShoulderX = -0.08;
        pose.leftElbowX = -0.26;
      }
      pose.torsoPitch = -0.016 + beatIntensity * 0.015;
      return pose;
    }

    // open_present: poised executive presentation toward left/right wing while staying open to viewer
    const lift = 0.24 + beatIntensity * 0.5;
    if (side === 'left') {
      pose.leftShoulderX = -0.18 - lift * 0.34;
      pose.leftShoulderZ = 0.2 + lift * 0.18;
      pose.leftElbowX = -0.38 - lift * 0.54;
      pose.leftWristX = 0.16 * lift;
      pose.leftWristY = 0.54 * lift;
      pose.leftWristZ = 0.18 * lift;
      pose.torsoYaw = -0.065;
      pose.activeHandSide = 'left';

      pose.rightShoulderX = -0.08;
      pose.rightShoulderZ = -0.17;
      pose.rightElbowX = -0.28;
      pose.rightWristY = -0.12;
    } else {
      pose.rightShoulderX = -0.18 - lift * 0.34;
      pose.rightShoulderZ = -(0.2 + lift * 0.18);
      pose.rightElbowX = -0.38 - lift * 0.54;
      pose.rightWristX = 0.16 * lift;
      pose.rightWristY = -0.54 * lift;
      pose.rightWristZ = -0.18 * lift;
      pose.torsoYaw = 0.065;
      pose.activeHandSide = 'right';

      pose.leftShoulderX = -0.08;
      pose.leftShoulderZ = 0.17;
      pose.leftElbowX = -0.28;
      pose.leftWristY = 0.12;
    }
    pose.torsoPitch = -0.012 + beatIntensity * 0.014;
    return pose;
  }
}
