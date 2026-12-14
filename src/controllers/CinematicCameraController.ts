import * as THREE from 'three';
import {
  CameraShotPreset,
  CommunicationState,
  PresentationMode,
  ResearchPhase,
} from '../types';
import { ContextualCameraController } from './ContextualCameraController';

export interface CameraTargetParams {
  dt: number;
  elapsed?: number;
  mode: PresentationMode;
  researchPhase?: ResearchPhase;
  faceState?: CommunicationState;
  cameraPreset?: CameraShotPreset;
  aspect: number;
  viewportWidth: number;
  pointerNorm: { x: number; y: number };
  reducedMotion: boolean;
}

/**
 * Controls smooth, continuous cinematic camera transitions inside Three.js
 * using critically damped interpolation across position, look-at target, and FOV.
 */
export class CinematicCameraController {
  private currentPos = new THREE.Vector3(0, 1.38, 1.92);
  private currentLookAt = new THREE.Vector3(0, 1.33, 0);
  private currentFov = 31;

  update(camera: THREE.PerspectiveCamera, params: CameraTargetParams): boolean {
    const {
      dt,
      elapsed = 0,
      mode,
      researchPhase = 'idle',
      faceState = 'idle',
      cameraPreset = mode === 'intelligence' ? 'wide_presenter' : 'closeup',
      aspect,
      viewportWidth,
      pointerNorm,
      reducedMotion,
    } = params;

    const target = ContextualCameraController.resolveTarget({
      mode,
      researchPhase,
      faceState,
      cameraPreset,
      aspect,
      viewportWidth,
      pointerNorm,
    });

    // Ultra-subtle cinematic breathing drift in wide laboratory mode
    const floatOffsetX =
      !reducedMotion && mode === 'intelligence' ? Math.sin(elapsed * 0.42) * 0.018 : 0;
    const floatOffsetY =
      !reducedMotion && mode === 'intelligence' ? Math.cos(elapsed * 0.56) * 0.01 : 0;

    const dampLambda = reducedMotion ? 24 : target.dampLambda;

    const prevX = this.currentPos.x;
    const prevY = this.currentPos.y;
    const prevZ = this.currentPos.z;
    const prevLookY = this.currentLookAt.y;

    this.currentPos.x = THREE.MathUtils.damp(
      this.currentPos.x,
      target.posX + floatOffsetX,
      dampLambda,
      dt
    );
    this.currentPos.y = THREE.MathUtils.damp(
      this.currentPos.y,
      target.posY + floatOffsetY,
      dampLambda,
      dt
    );
    this.currentPos.z = THREE.MathUtils.damp(
      this.currentPos.z,
      target.posZ,
      dampLambda,
      dt
    );

    this.currentLookAt.x = THREE.MathUtils.damp(
      this.currentLookAt.x,
      target.lookX,
      dampLambda,
      dt
    );
    this.currentLookAt.y = THREE.MathUtils.damp(
      this.currentLookAt.y,
      target.lookY,
      dampLambda,
      dt
    );
    this.currentLookAt.z = THREE.MathUtils.damp(
      this.currentLookAt.z,
      target.lookZ,
      dampLambda,
      dt
    );
    this.currentFov = THREE.MathUtils.damp(this.currentFov, target.fov, dampLambda, dt);

    camera.position.copy(this.currentPos);
    camera.lookAt(this.currentLookAt);

    if (Math.abs(camera.fov - this.currentFov) > 0.02) {
      camera.fov = this.currentFov;
      camera.updateProjectionMatrix();
    }

    const moved =
      Math.abs(this.currentPos.x - prevX) +
      Math.abs(this.currentPos.y - prevY) +
      Math.abs(this.currentPos.z - prevZ) +
      Math.abs(this.currentLookAt.y - prevLookY);

    return moved > 0.0005;
  }

  snap(camera: THREE.PerspectiveCamera, params: Omit<CameraTargetParams, 'dt'>): void {
    this.update(camera, { ...params, dt: 1.5, reducedMotion: true });
  }
}
