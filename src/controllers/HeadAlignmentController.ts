import * as THREE from 'three';
import { CommunicationState, ExpressionBlend } from '../types';
import { RobotRigHandles } from '../3d/Robot3DModel';
import { GazeSolution } from './GazeTrackingController';
import { RobotBehaviorContext } from './PresentationAwarenessController';
import { resolveBlendedExpressionProfile } from '../engines/FaceExpressionEngine';
import {
  ExpressionTransitionTracker,
  SpeechMouthShape,
  SpeechVisemeSynthesizer,
} from '../engines/ExpressionTransitionEngine';

export interface HeadAlignmentInput {
  dt: number;
  elapsed: number;
  faceState: CommunicationState;
  expressionBlend?: ExpressionBlend;
  behaviorContext?: RobotBehaviorContext;
  speechAmplitude: number;
  isSpeaking: boolean;
  reducedMotion: boolean;
  gaze: GazeSolution;
  facialIntensity?: number;
  animationIntensity?: number;
}

/**
 * Distributes camera-locked gaze across neck (~32%) and head (~68%), while driving
 * smooth continuous expression transitions across curved 3D matte-white eyelids,
 * glossy pure-black eye domes + catchlight gaze shifts, and a minimal curved mouth.
 */
export class HeadAlignmentController {
  private transitionTracker = new ExpressionTransitionTracker();
  private speechSynth = new SpeechVisemeSynthesizer();
  private mouthShape: SpeechMouthShape = {
    isActivelySpeaking: false,
    openY: 0,
    widthX: 1,
    roundness: 0,
    jawDrop: 0,
    cornerLift: 0,
  };

  private curMouthWidth = 0.056;
  private curMouthSmile = 0.96;
  private curMouthOpen = 0;
  private curMouthRound = 0;
  private curMouthSkew = 0;

  update(rig: RobotRigHandles, input: HeadAlignmentInput): void {
    const {
      dt,
      elapsed,
      faceState,
      expressionBlend,
      behaviorContext = 'neutral',
      speechAmplitude,
      isSpeaking,
      reducedMotion,
      gaze,
      facialIntensity = 0.72,
      animationIntensity = 0.7,
    } = input;

    const transition = this.transitionTracker.update(
      expressionBlend,
      faceState,
      dt,
      elapsed,
      reducedMotion
    );
    const exprRaw = resolveBlendedExpressionProfile(transition.blend, faceState);
    const faceScale = 0.45 + THREE.MathUtils.clamp(facialIntensity, 0.1, 1) * 0.78;
    const animScale = 0.45 + THREE.MathUtils.clamp(animationIntensity, 0.1, 1) * 0.78;

    const expr = {
      ...exprRaw,
      eyeScaleY: 1 + (exprRaw.eyeScaleY - 1) * faceScale,
      eyeScaleX: 1 + (exprRaw.eyeScaleX - 1) * faceScale,
      eyeAsymmetry: exprRaw.eyeAsymmetry * faceScale,
      upperLidClose: THREE.MathUtils.clamp(exprRaw.upperLidClose * faceScale, -0.25, 0.88),
      lowerLidRaise: THREE.MathUtils.clamp(exprRaw.lowerLidRaise * faceScale, -0.15, 0.65),
      pupilScale: 1 + (exprRaw.pupilScale - 1) * faceScale,
      browLeftY: exprRaw.browLeftY * faceScale,
      browRightY: exprRaw.browRightY * faceScale,
      browLeftRotZ: exprRaw.browLeftRotZ * faceScale,
      browRightRotZ: exprRaw.browRightRotZ * faceScale,
      mouthCurveScaleY: exprRaw.mouthCurveScaleY * (0.72 + facialIntensity * 0.42),
      mouthCurveRotZ: exprRaw.mouthCurveRotZ * faceScale,
      mouthOpenBias: exprRaw.mouthOpenBias * (0.65 + facialIntensity * 0.42),
    };
    const primaryEmotion = transition.blend.primary || 'neutral';

    // Subtle anticipation dip on sudden excitement / surprise
    const anticipationPitch = transition.anticipation * -0.032 * animScale;

    const neckYaw = gaze.targetYaw * 0.32;
    const neckPitch = gaze.targetPitch * 0.28 + anticipationPitch * 0.3;
    const headYaw = gaze.targetYaw * 0.68;
    const headPitch = gaze.targetPitch * 0.72 + gaze.ackNodOffset + anticipationPitch * 0.7;

    rig.neckPivot.rotation.y = THREE.MathUtils.damp(
      rig.neckPivot.rotation.y,
      neckYaw,
      gaze.headDamp,
      dt
    );
    rig.neckPivot.rotation.x = THREE.MathUtils.damp(
      rig.neckPivot.rotation.x,
      neckPitch,
      gaze.headDamp,
      dt
    );

    rig.headPivot.rotation.y = THREE.MathUtils.damp(
      rig.headPivot.rotation.y,
      headYaw,
      gaze.headDamp,
      dt
    );
    rig.headPivot.rotation.x = THREE.MathUtils.damp(
      rig.headPivot.rotation.x,
      headPitch,
      gaze.headDamp,
      dt
    );
    rig.headPivot.rotation.z = THREE.MathUtils.damp(
      rig.headPivot.rotation.z,
      gaze.targetRoll,
      gaze.headDamp,
      dt
    );

    // 1. Glossy Pure-Black 3D Eye Domes + Subtle Gaze Dome Tilt + Seamless Matte-White Eyelids
    const leftEyeXScale = THREE.MathUtils.clamp(expr.eyeScaleX, 0.92, 1.14);
    const rightEyeXScale = THREE.MathUtils.clamp(expr.eyeScaleX, 0.92, 1.14);
    const leftEyeYScale = THREE.MathUtils.clamp(expr.eyeScaleY - expr.eyeAsymmetry * 0.22, 0.86, 1.16);
    const rightEyeYScale = THREE.MathUtils.clamp(expr.eyeScaleY + expr.eyeAsymmetry * 0.22, 0.86, 1.16);

    rig.eyeLeftGroup.scale.x = THREE.MathUtils.damp(rig.eyeLeftGroup.scale.x, leftEyeXScale, 12, dt);
    rig.eyeRightGroup.scale.x = THREE.MathUtils.damp(rig.eyeRightGroup.scale.x, rightEyeXScale, 12, dt);
    rig.eyeLeftGroup.scale.y = THREE.MathUtils.damp(rig.eyeLeftGroup.scale.y, leftEyeYScale, 12, dt);
    rig.eyeRightGroup.scale.y = THREE.MathUtils.damp(rig.eyeRightGroup.scale.y, rightEyeYScale, 12, dt);

    // Subtle eye dome micro-tracking so glossy reflections follow attention naturally
    const eyeTiltY = gaze.pupilX * 4.2;
    const eyeTiltX = -gaze.pupilY * 4.2;
    rig.eyeLeftGroup.rotation.y = THREE.MathUtils.damp(rig.eyeLeftGroup.rotation.y, -0.24 + eyeTiltY, gaze.eyeDamp, dt);
    rig.eyeRightGroup.rotation.y = THREE.MathUtils.damp(rig.eyeRightGroup.rotation.y, 0.24 + eyeTiltY, gaze.eyeDamp, dt);
    rig.eyeLeftGroup.rotation.x = THREE.MathUtils.damp(rig.eyeLeftGroup.rotation.x, eyeTiltX, gaze.eyeDamp, dt);
    rig.eyeRightGroup.rotation.x = THREE.MathUtils.damp(rig.eyeRightGroup.rotation.x, eyeTiltX, gaze.eyeDamp, dt);

    // Eyelids stay retracted cleanly out of sight at rest, sweeping seamlessly over the black dome on blinks & emotions
    const blink = gaze.blinkFactor;
    const leftPlayfulSquint = primaryEmotion === 'playful' ? 0.14 : 0;
    const rightPlayfulSquint =
      primaryEmotion === 'playful' ? 0.42 : primaryEmotion === 'amused' ? 0.18 : 0;

    const upperAmountL = THREE.MathUtils.clamp(
      Math.max(0, expr.upperLidClose + leftPlayfulSquint),
      0,
      1
    );
    const upperAmountR = THREE.MathUtils.clamp(
      Math.max(0, expr.upperLidClose + rightPlayfulSquint),
      0,
      1
    );
    const lowerAmountL = THREE.MathUtils.clamp(Math.max(0, expr.lowerLidRaise), 0, 1);
    const lowerAmountR = THREE.MathUtils.clamp(
      Math.max(0, expr.lowerLidRaise - rightPlayfulSquint * 0.25),
      0,
      1
    );

    const targetUpperL = THREE.MathUtils.lerp(-1.32 + upperAmountL * 1.15, 0.14, blink);
    const targetUpperR = THREE.MathUtils.lerp(-1.32 + upperAmountR * 1.15, 0.14, blink);
    const targetLowerL = THREE.MathUtils.lerp(1.32 - lowerAmountL * 0.92, -0.02, blink * 0.85);
    const targetLowerR = THREE.MathUtils.lerp(1.32 - lowerAmountR * 0.92, -0.02, blink * 0.85);

    const lidDamp = blink > 0.02 ? 36 : 14;
    rig.upperLidLeft.rotation.x = THREE.MathUtils.damp(rig.upperLidLeft.rotation.x, targetUpperL, lidDamp, dt);
    rig.upperLidRight.rotation.x = THREE.MathUtils.damp(rig.upperLidRight.rotation.x, targetUpperR, lidDamp, dt);
    rig.lowerLidLeft.rotation.x = THREE.MathUtils.damp(rig.lowerLidLeft.rotation.x, targetLowerL, lidDamp, dt);
    rig.lowerLidRight.rotation.x = THREE.MathUtils.damp(rig.lowerLidRight.rotation.x, targetLowerR, lidDamp, dt);

    rig.upperLidLeft.visible = blink > 0.03 || upperAmountL > 0.07 || rig.upperLidLeft.rotation.x > -1.16;
    rig.upperLidRight.visible = blink > 0.03 || upperAmountR > 0.07 || rig.upperLidRight.rotation.x > -1.16;
    rig.lowerLidLeft.visible = blink > 0.03 || lowerAmountL > 0.08 || rig.lowerLidLeft.rotation.x < 1.16;
    rig.lowerLidRight.visible = blink > 0.03 || lowerAmountR > 0.08 || rig.lowerLidRight.rotation.x < 1.16;

    // Emotional lid slant (empathy on concerned/sad, sharper focus on angry)
    const lidCant =
      primaryEmotion === 'angry'
        ? 0.2
        : primaryEmotion === 'sad' || primaryEmotion === 'crying' || primaryEmotion === 'concerned'
        ? -0.18
        : 0;
    rig.upperLidLeft.rotation.z = THREE.MathUtils.damp(rig.upperLidLeft.rotation.z, lidCant, 10, dt);
    rig.upperLidRight.rotation.z = THREE.MathUtils.damp(rig.upperLidRight.rotation.z, -lidCant, 10, dt);

    // 2. Curved rectangular softbox reflection tracking tangentially along eyeball sphere
    const glintYaw = gaze.pupilX * 14.0;
    const glintPitch = -gaze.pupilY * 14.0;
    rig.pupilLeft.rotation.y = THREE.MathUtils.damp(rig.pupilLeft.rotation.y, glintYaw, gaze.eyeDamp, dt);
    rig.pupilLeft.rotation.x = THREE.MathUtils.damp(rig.pupilLeft.rotation.x, glintPitch, gaze.eyeDamp, dt);
    rig.pupilRight.rotation.y = THREE.MathUtils.damp(rig.pupilRight.rotation.y, glintYaw, gaze.eyeDamp, dt);
    rig.pupilRight.rotation.x = THREE.MathUtils.damp(rig.pupilRight.rotation.x, glintPitch, gaze.eyeDamp, dt);

    const pScale = THREE.MathUtils.clamp(expr.pupilScale, 0.86, 1.1);
    rig.pupilLeft.scale.x = THREE.MathUtils.damp(rig.pupilLeft.scale.x, pScale * 0.99, 11, dt);
    rig.pupilLeft.scale.y = THREE.MathUtils.damp(rig.pupilLeft.scale.y, pScale, 11, dt);
    rig.pupilRight.scale.x = THREE.MathUtils.damp(rig.pupilRight.scale.x, pScale * 0.99, 11, dt);
    rig.pupilRight.scale.y = THREE.MathUtils.damp(rig.pupilRight.scale.y, pScale, 11, dt);

    // Keep forehead brows hidden for the pure Signature Face identity
    rig.browLeft.visible = false;
    rig.browRight.visible = false;
    void behaviorContext;

    // 3. Minimal Deformable 3D Mouth + Restrained Clean Speech Articulation (Ref 1)
    this.speechSynth.update(
      {
        isSpeaking,
        faceState,
        speechAmplitude,
        emotion: primaryEmotion,
        smileBias: expr.mouthCurveScaleY,
        widthBias: expr.speakingWidthBias,
        dt,
        elapsed,
        reducedMotion,
      },
      this.mouthShape
    );

    const canArticulateSpeech = this.mouthShape.isActivelySpeaking && faceState !== 'listening';
    const baseMouthWidth = 0.056;
    const targetWidth =
      baseMouthWidth *
      (canArticulateSpeech
        ? THREE.MathUtils.clamp(this.mouthShape.widthX, 0.76, 1.1)
        : THREE.MathUtils.clamp(expr.mouthCurveScaleX, 0.76, 1.1));
    const targetOpen =
      faceState === 'listening'
        ? 0
        : canArticulateSpeech
        ? THREE.MathUtils.clamp(Math.max(expr.mouthOpenBias * 0.25, this.mouthShape.openY * 0.62), 0, 0.34)
        : THREE.MathUtils.clamp(expr.mouthOpenBias, 0, 0.26);
    const targetRound = canArticulateSpeech
      ? Math.max(expr.mouthRoundness * 0.45, this.mouthShape.roundness)
      : expr.mouthRoundness;
    const targetSmile = canArticulateSpeech
      ? THREE.MathUtils.clamp(expr.mouthCurveScaleY * 0.72, -0.45, 1.08)
      : expr.mouthCurveScaleY;
    const targetSkew = expr.mouthCurveRotZ;

    const mouthDamp = canArticulateSpeech ? 24 : 13;
    this.curMouthWidth = THREE.MathUtils.damp(this.curMouthWidth, targetWidth, mouthDamp, dt);
    this.curMouthOpen = THREE.MathUtils.damp(this.curMouthOpen, targetOpen, mouthDamp, dt);
    this.curMouthRound = THREE.MathUtils.damp(this.curMouthRound, targetRound, mouthDamp, dt);
    this.curMouthSmile = THREE.MathUtils.damp(this.curMouthSmile, targetSmile, 12, dt);
    this.curMouthSkew = THREE.MathUtils.damp(this.curMouthSkew, targetSkew, 12, dt);

    rig.mouthDynamic.update({
      width: this.curMouthWidth,
      smile: this.curMouthSmile,
      openAmount: this.curMouthOpen,
      roundness: this.curMouthRound,
      skewZ: this.curMouthSkew,
      thickness: 0.0054,
      curveDepth: 0.0075,
    });
    rig.mouthCavityMesh.visible = this.curMouthOpen > 0.025;
    rig.mouthRigGroup.position.y = THREE.MathUtils.damp(
      rig.mouthRigGroup.position.y,
      -0.088 + expr.mouthCurvePosY - this.curMouthOpen * 0.003,
      14,
      dt
    );

    rig.mouthCurve.visible = false;
    rig.mouthAperture.visible = false;
    rig.collarIndicatorMat.emissiveIntensity = 0;
  }
}
