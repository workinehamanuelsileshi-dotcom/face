import {
  CameraShotPreset,
  CommunicationState,
  PresentationMode,
  ResearchPhase,
} from '../types';

export interface ContextualCameraInput {
  mode: PresentationMode;
  researchPhase: ResearchPhase;
  faceState: CommunicationState;
  cameraPreset: CameraShotPreset;
  aspect: number;
  viewportWidth: number;
  pointerNorm: { x: number; y: number };
}

export interface CameraTargetPose {
  posX: number;
  posY: number;
  posZ: number;
  lookX: number;
  lookY: number;
  lookZ: number;
  fov: number;
  dampLambda: number;
}

/**
 * Resolves smooth contextual camera framing presets across State A (Personal Close-Up)
 * and State B (Cinematic Research & Presentation Laboratory), including focus shifts
 * and instant user-priority re-framing upon interruption.
 */
export class ContextualCameraController {
  static resolveTarget(input: ContextualCameraInput): CameraTargetPose {
    const {
      mode,
      researchPhase,
      faceState,
      cameraPreset,
      aspect,
      viewportWidth,
      pointerNorm,
    } = input;

    const isDesktop = viewportWidth >= 1024;
    const isNarrow = aspect < 0.78;

    // 1. User-priority re-centering on voice interruption in intelligence mode
    if (cameraPreset === 'user_priority' || (mode === 'intelligence' && faceState === 'listening')) {
      return {
        posX: pointerNorm.x * 0.05,
        posY: (isDesktop ? 1.10 : 1.06) + pointerNorm.y * 0.03,
        posZ: isNarrow ? 2.70 : 2.26,
        lookX: 0,
        lookY: isDesktop ? 1.04 : 0.96,
        lookZ: 0,
        fov: 32,
        dampLambda: 7.4,
      };
    }

    // 2. State A: Personal Close-Up (Reference Image 1 framing: full spherical head + soft upper shoulders)
    if (
      cameraPreset === 'closeup' ||
      (mode === 'companion' &&
        (researchPhase === 'idle' || researchPhase === 'followup'))
    ) {
      return {
        posX: pointerNorm.x * 0.035,
        posY: 1.15 + pointerNorm.y * 0.02,
        posZ: isNarrow ? 1.94 : 1.66,
        lookX: 0,
        lookY: 1.12,
        lookZ: 0,
        fov: 29.5,
        dampLambda: 5.2,
      };
    }

    // 3. Transitional pull-back during initial request understanding
    if (cameraPreset === 'medium_transition' || researchPhase === 'understanding') {
      return {
        posX: pointerNorm.x * 0.07,
        posY: 1.0 + pointerNorm.y * 0.035,
        posZ: isNarrow ? 2.66 : 2.26,
        lookX: 0,
        lookY: 0.9,
        lookZ: -0.04,
        fov: 32.5,
        dampLambda: 5.6,
      };
    }

    // 4. State B: Wide Cinematic Research & Presenter Shot (Reference Image 2 full-body framing)
    const basePosY = isDesktop ? 0.86 : 0.78;
    const basePosZ = isDesktop ? 2.66 : isNarrow ? 3.5 : 3.0;
    const baseLookY = isDesktop ? 0.74 : 0.62;
    const baseFov = isDesktop ? 34 : 36;

    let posX = pointerNorm.x * 0.13;
    let posY = basePosY + pointerNorm.y * 0.06;
    let posZ = basePosZ;
    let lookX = 0;
    let lookY = baseLookY;
    const lookZ = -0.08;
    let fov = baseFov;

    if (cameraPreset === 'detailed_inspection') {
      return {
        posX: isDesktop ? 0.34 : 0.16,
        posY: 0.92 + pointerNorm.y * 0.04,
        posZ: isNarrow ? 2.74 : 2.26,
        lookX: isDesktop ? 0.24 : 0.1,
        lookY: 0.72,
        lookZ: 0.08,
        fov: 32,
        dampLambda: 6.2,
      };
    }

    if (isDesktop) {
      if (cameraPreset === 'focus_left') {
        posX -= 0.28;
        posZ -= 0.24;
        lookX = -0.16;
        fov = 35.5;
      } else if (cameraPreset === 'focus_right') {
        posX += 0.28;
        posZ -= 0.24;
        lookX = 0.16;
        fov = 35.5;
      } else if (cameraPreset === 'focus_chart') {
        posX += 0.34;
        posY += 0.03;
        posZ -= 0.22;
        lookX = 0.19;
        lookY += 0.04;
        fov = 35.5;
      }
    }

    return {
      posX,
      posY,
      posZ,
      lookX,
      lookY,
      lookZ,
      fov,
      dampLambda: 4.8,
    };
  }
}
