import { CommunicationState, PresentationMode } from '../types';
import { RobotRigHandles } from '../3d/Robot3DModel';
import { PresenterGestureController } from './PresenterGestureController';

export interface RobotBodyInput {
  dt: number;
  elapsed: number;
  mode: PresentationMode;
  faceState: CommunicationState;
  presenterPosture: 'neutral' | 'presenting' | 'listening' | 'paused';
  speechAmplitude: number;
  gazeBiasX: number;
  reducedMotion: boolean;
}

/**
 * Compatibility facade delegating full upper-body & wrist articulation
 * to PresenterGestureController.
 */
export class RobotBodyController {
  private gestureCtrl = new PresenterGestureController();

  update(rig: RobotRigHandles, input: RobotBodyInput): void {
    this.gestureCtrl.update(rig, {
      dt: input.dt,
      elapsed: input.elapsed,
      mode: input.mode,
      faceState: input.faceState,
      presenterPosture: input.presenterPosture,
      gazeBiasX: input.gazeBiasX,
      envelope: {
        beatIntensity: input.presenterPosture === 'presenting' ? 0.35 + input.speechAmplitude * 0.4 : 0,
        emphasisHold: 0,
        activeSide: input.gazeBiasX < -1.5 ? 'left' : 'right',
        style: input.mode === 'intelligence' ? 'open_palm' : 'neutral',
        behaviorContext:
          input.faceState === 'listening'
            ? 'listening'
            : input.mode === 'intelligence'
            ? 'presenting_research'
            : 'neutral',
      },
      reducedMotion: input.reducedMotion,
    });
  }
}
