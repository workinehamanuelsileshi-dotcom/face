import * as THREE from 'three';
import { CommunicationState, PresentationMode } from '../types';
import { RobotRigHandles } from '../3d/Robot3DModel';
import { GazeTrackingController } from './GazeTrackingController';
import { HeadAlignmentController } from './HeadAlignmentController';

export interface RobotAnimationInput {
  dt: number;
  elapsed: number;
  mode: PresentationMode;
  faceState: CommunicationState;
  speechAmplitude: number;
  isSpeaking: boolean;
  acknowledgmentNonce: number;
  pointerNorm: { x: number; y: number };
  pointerActive: boolean;
  presenterGazeBias: { x: number; y: number };
  reducedMotion: boolean;
}

/**
 * Compatibility facade delegating facial animation and camera-locked gaze
 * to GazeTrackingController and HeadAlignmentController.
 */
export class RobotAnimationController {
  private gazeCtrl = new GazeTrackingController();
  private headCtrl = new HeadAlignmentController();
  private fallbackCamPos = new THREE.Vector3(0, 1.38, 1.92);

  update(rig: RobotRigHandles, input: RobotAnimationInput): void {
    const gaze = this.gazeCtrl.update(rig, {
      dt: input.dt,
      elapsed: input.elapsed,
      mode: input.mode,
      faceState: input.faceState,
      isSpeaking: input.isSpeaking,
      acknowledgmentNonce: input.acknowledgmentNonce,
      pointerNorm: input.pointerNorm,
      pointerActive: input.pointerActive,
      lastPointerMoveAt: input.pointerActive ? input.elapsed : -999,
      contentGlanceSide:
        input.presenterGazeBias.x < -1.5
          ? 'left'
          : input.presenterGazeBias.x > 1.5
          ? 'right'
          : 'center',
      contentGlanceNonce: 0,
      reducedMotion: input.reducedMotion,
      cameraPosition: this.fallbackCamPos,
    });

    this.headCtrl.update(rig, {
      dt: input.dt,
      elapsed: input.elapsed,
      faceState: input.faceState,
      speechAmplitude: input.speechAmplitude,
      isSpeaking: input.isSpeaking,
      reducedMotion: input.reducedMotion,
      gaze,
    });
  }
}
