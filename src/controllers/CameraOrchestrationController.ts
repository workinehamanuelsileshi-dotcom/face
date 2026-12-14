import * as THREE from 'three';
import {
  CameraShotPreset,
  CommunicationState,
  PresentationMode,
  ResearchPhase,
} from '../types';
import { ContextualCameraController } from './ContextualCameraController';

export interface CameraOrchestrationParams {
  dt: number;
  elapsed: number;
  mode: PresentationMode;
  researchPhase: ResearchPhase;
  faceState: CommunicationState;
  cameraPreset: CameraShotPreset;
  focusedWorldPos?: THREE.Vector3 | null;
  hasFocusedObject: boolean;
  aspect: number;
  viewportWidth: number;
  pointerNorm: { x: number; y: number };
  reducedMotion: boolean;
}

/**
 * Unifies cinematic preset framing (Close-Up, Medium Transition, Wide Research Lab,
 * Object Inspection) with smooth user mouse/touch orbit and scroll/pinch/voice zoom.
 */
export class CameraOrchestrationController {
  private currentPos = new THREE.Vector3(0, 1.38, 1.92);
  private currentLookAt = new THREE.Vector3(0, 1.33, 0);
  private currentFov = 31;

  private userOrbitYaw = 0;
  private userOrbitPitch = 0;
  private targetOrbitYaw = 0;
  private targetOrbitPitch = 0;

  private userZoom = 0; // positive = closer, negative = farther
  private targetZoom = 0;

  private tmpOffset = new THREE.Vector3();

  adjustZoom(delta: number): void {
    this.targetZoom = THREE.MathUtils.clamp(this.targetZoom + delta, -0.95, 1.15);
  }

  adjustOrbit(deltaYaw: number, deltaPitch: number): void {
    this.targetOrbitYaw = THREE.MathUtils.clamp(
      this.targetOrbitYaw + deltaYaw,
      -0.85,
      0.85
    );
    this.targetOrbitPitch = THREE.MathUtils.clamp(
      this.targetOrbitPitch + deltaPitch,
      -0.32,
      0.42
    );
  }

  resetUserOffsets(): void {
    this.targetOrbitYaw = 0;
    this.targetOrbitPitch = 0;
    this.targetZoom = 0;
  }

  getZoomFactor(): number {
    return this.targetZoom;
  }

  update(camera: THREE.PerspectiveCamera, params: CameraOrchestrationParams): void {
    const {
      dt,
      elapsed,
      mode,
      researchPhase,
      faceState,
      cameraPreset,
      focusedWorldPos,
      hasFocusedObject,
      aspect,
      viewportWidth,
      pointerNorm,
      reducedMotion,
    } = params;

    const baseTarget = ContextualCameraController.resolveTarget({
      mode,
      researchPhase,
      faceState,
      cameraPreset,
      aspect,
      viewportWidth,
      pointerNorm,
    });

    let targetPosX = baseTarget.posX;
    let targetPosY = baseTarget.posY;
    let targetPosZ = baseTarget.posZ;
    let targetLookX = baseTarget.lookX;
    let targetLookY = baseTarget.lookY;
    let targetLookZ = baseTarget.lookZ;
    let targetFov = baseTarget.fov;

    // Pull framing cleanly toward an actively inspected 3D object while keeping robot visible
    if (
      mode === 'intelligence' &&
      hasFocusedObject &&
      focusedWorldPos &&
      cameraPreset !== 'user_priority' &&
      faceState !== 'listening'
    ) {
      const pull = cameraPreset === 'detailed_inspection' ? 0.72 : 0.42;
      const fx = THREE.MathUtils.clamp(focusedWorldPos.x * pull, -0.78, 0.78);
      const fy = THREE.MathUtils.clamp((focusedWorldPos.y - 0.85) * 0.35, -0.22, 0.28);
      targetLookX = fx;
      targetLookY = baseTarget.lookY + fy;
      targetLookZ = focusedWorldPos.z * 0.35;
      targetPosX =
        cameraPreset === 'detailed_inspection'
          ? fx * 0.92
          : baseTarget.posX + fx * 0.72;
      targetPosY = baseTarget.posY + fy * 0.55;
      if (cameraPreset === 'focus_object') {
        targetPosZ = Math.max(2.65, baseTarget.posZ - 0.58);
        targetFov = 35.5;
      } else if (cameraPreset === 'detailed_inspection') {
        targetPosZ = Math.max(2.05, baseTarget.posZ - 0.15);
        targetFov = 31.5;
      }
    }

    // Smoothly reset orbit when returning to intimate Companion close-up
    if (mode === 'companion' && researchPhase === 'idle') {
      this.targetOrbitYaw = THREE.MathUtils.damp(this.targetOrbitYaw, 0, 5, dt);
      this.targetOrbitPitch = THREE.MathUtils.damp(this.targetOrbitPitch, 0, 5, dt);
      this.targetZoom = THREE.MathUtils.clamp(this.targetZoom, -0.35, 0.45);
    }

    const userDamp = reducedMotion ? 22 : 9.0;
    this.userOrbitYaw = THREE.MathUtils.damp(
      this.userOrbitYaw,
      this.targetOrbitYaw,
      userDamp,
      dt
    );
    this.userOrbitPitch = THREE.MathUtils.damp(
      this.userOrbitPitch,
      this.targetOrbitPitch,
      userDamp,
      dt
    );
    this.userZoom = THREE.MathUtils.damp(this.userZoom, this.targetZoom, userDamp, dt);

    // Apply spherical user orbit + zoom relative to look-at pivot
    this.tmpOffset.set(
      targetPosX - targetLookX,
      targetPosY - targetLookY,
      targetPosZ - targetLookZ
    );
    const radius = Math.max(1.25, this.tmpOffset.length() - this.userZoom);
    this.tmpOffset.normalize().multiplyScalar(radius);

    const cosY = Math.cos(this.userOrbitYaw);
    const sinY = Math.sin(this.userOrbitYaw);
    const rx = this.tmpOffset.x * cosY + this.tmpOffset.z * sinY;
    const rz = -this.tmpOffset.x * sinY + this.tmpOffset.z * cosY;
    const ry = THREE.MathUtils.clamp(
      this.tmpOffset.y + this.userOrbitPitch * 1.15,
      -0.35,
      1.65
    );

    const floatOffsetX =
      !reducedMotion && mode === 'intelligence' ? Math.sin(elapsed * 0.42) * 0.014 : 0;
    const floatOffsetY =
      !reducedMotion && mode === 'intelligence' ? Math.cos(elapsed * 0.56) * 0.008 : 0;

    const dampLambda = reducedMotion ? 24 : baseTarget.dampLambda;

    this.currentPos.x = THREE.MathUtils.damp(
      this.currentPos.x,
      targetLookX + rx + floatOffsetX,
      dampLambda,
      dt
    );
    this.currentPos.y = THREE.MathUtils.damp(
      this.currentPos.y,
      targetLookY + ry + floatOffsetY,
      dampLambda,
      dt
    );
    this.currentPos.z = THREE.MathUtils.damp(
      this.currentPos.z,
      targetLookZ + rz,
      dampLambda,
      dt
    );

    this.currentLookAt.x = THREE.MathUtils.damp(
      this.currentLookAt.x,
      targetLookX,
      dampLambda,
      dt
    );
    this.currentLookAt.y = THREE.MathUtils.damp(
      this.currentLookAt.y,
      targetLookY,
      dampLambda,
      dt
    );
    this.currentLookAt.z = THREE.MathUtils.damp(
      this.currentLookAt.z,
      targetLookZ,
      dampLambda,
      dt
    );
    this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, dampLambda, dt);

    camera.position.copy(this.currentPos);
    camera.lookAt(this.currentLookAt);

    if (Math.abs(camera.fov - this.currentFov) > 0.02) {
      camera.fov = this.currentFov;
      camera.updateProjectionMatrix();
    }
  }

  snap(camera: THREE.PerspectiveCamera, params: Omit<CameraOrchestrationParams, 'dt' | 'elapsed'>): void {
    this.update(camera, {
      ...params,
      dt: 1.5,
      elapsed: 0,
      reducedMotion: true,
    });
  }
}
