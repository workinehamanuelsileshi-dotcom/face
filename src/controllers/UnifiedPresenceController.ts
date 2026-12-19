import {
  CommunicationState,
  CompanionEmotion,
  ExpressionBlend,
  PresentationMode,
  ResearchPhase,
} from '../types';
import {
  CharacterAnimationOutput,
  CharacterUpdateContext,
} from '../3d/CharacterRigAdapter';
import { RobotRigHandles } from '../3d/Robot3DModel';
import { BodyGestureId, PoseTemplateId } from './BodyGestureLibrary';
import { GazeTrackingController } from './GazeTrackingController';
import { HeadAlignmentController } from './HeadAlignmentController';
import { RobotSpatialInteractionController } from './RobotSpatialInteractionController';

export type CharacterMood =
  | 'neutral'
  | 'calm'
  | 'happy'
  | 'amused'
  | 'curious'
  | 'thoughtful'
  | 'empathetic'
  | 'excited'
  | 'listening'
  | 'presenting';

interface MoodConfig {
  mood: CharacterMood;
  poseTemplate: PoseTemplateId;
  defaultEmotion: CompanionEmotion;
  holdDurationSec: number;
  blinkFrequencyScale: number;
}

const MOOD_TABLE: Record<CharacterMood, MoodConfig> = {
  neutral: {
    mood: 'neutral',
    poseTemplate: 'upright_warm',
    defaultEmotion: 'neutral',
    holdDurationSec: 0,
    blinkFrequencyScale: 1.0,
  },
  calm: {
    mood: 'calm',
    poseTemplate: 'upright_warm',
    defaultEmotion: 'calm',
    holdDurationSec: 7.5,
    blinkFrequencyScale: 0.88,
  },
  happy: {
    mood: 'happy',
    poseTemplate: 'upright_warm',
    defaultEmotion: 'happy',
    holdDurationSec: 6.5,
    blinkFrequencyScale: 1.04,
  },
  amused: {
    mood: 'amused',
    poseTemplate: 'upright_warm',
    defaultEmotion: 'amused',
    holdDurationSec: 6.0,
    blinkFrequencyScale: 1.08,
  },
  curious: {
    mood: 'curious',
    poseTemplate: 'curious_lean',
    defaultEmotion: 'curious',
    holdDurationSec: 7.0,
    blinkFrequencyScale: 0.94,
  },
  thoughtful: {
    mood: 'thoughtful',
    poseTemplate: 'thoughtful_poise',
    defaultEmotion: 'thinking',
    holdDurationSec: 5.5,
    blinkFrequencyScale: 0.82,
  },
  empathetic: {
    mood: 'empathetic',
    poseTemplate: 'gentle_empathy',
    defaultEmotion: 'concerned',
    holdDurationSec: 9.0,
    blinkFrequencyScale: 0.8,
  },
  excited: {
    mood: 'excited',
    poseTemplate: 'enthusiastic_lift',
    defaultEmotion: 'excited',
    holdDurationSec: 5.5,
    blinkFrequencyScale: 1.15,
  },
  listening: {
    mood: 'listening',
    poseTemplate: 'attentive_listen',
    defaultEmotion: 'listening',
    holdDurationSec: 0,
    blinkFrequencyScale: 0.92,
  },
  presenting: {
    mood: 'presenting',
    poseTemplate: 'presenter_ready',
    defaultEmotion: 'focused',
    holdDurationSec: 6.0,
    blinkFrequencyScale: 0.98,
  },
};

/**
 * TalkingHead-inspired unified presence coordinator for Face AI's minimalist character.
 * Synchronizes emotional mood persistence & decay, pose templates, non-repetitive gestures,
 * direct eye contact / gaze, subtle living blinks, speaking articulation, listening behavior,
 * calm idle breathing, and instant interruption handling without any external assets.
 */
export class UnifiedPresenceController {
  private spatialCtrl = new RobotSpatialInteractionController();
  private gazeCtrl = new GazeTrackingController();
  private headCtrl = new HeadAlignmentController();

  private activeMood: CharacterMood = 'neutral';
  private moodEnteredAt = 0;
  private lastActiveSpeechAt = 0;
  private lastFaceState: CommunicationState = 'idle';
  private lastEmittedBlend: ExpressionBlend | null = null;
  private blendScratch: ExpressionBlend = {
    primary: 'neutral',
    secondary: null,
    secondaryWeight: 0,
    intensity: 0.9,
  };

  getMood(): CharacterMood {
    return this.activeMood;
  }

  getPoseTemplate(): PoseTemplateId {
    return MOOD_TABLE[this.activeMood].poseTemplate;
  }

  interrupt(elapsedNow: number): void {
    this.activeMood = 'listening';
    this.moodEnteredAt = elapsedNow;
    this.spatialCtrl.interrupt(elapsedNow);
  }

  triggerGesture(gestureId: BodyGestureId, elapsedNow: number): boolean {
    return this.spatialCtrl.triggerGesture(gestureId, elapsedNow);
  }

  private mapEmotionToMood(
    emotion: CompanionEmotion | undefined,
    faceState: CommunicationState,
    mode: PresentationMode,
    researchPhase: ResearchPhase
  ): CharacterMood {
    if (faceState === 'listening') return 'listening';
    if (faceState === 'thinking') return 'thoughtful';

    switch (emotion) {
      case 'concerned':
      case 'sad':
      case 'crying':
        return 'empathetic';
      case 'excited':
      case 'laughing':
        return 'excited';
      case 'amused':
      case 'playful':
        return 'amused';
      case 'happy':
        return 'happy';
      case 'curious':
      case 'confused':
      case 'surprised':
      case 'shocked':
        return 'curious';
      case 'thinking':
        return 'thoughtful';
      case 'calm':
        return 'calm';
      case 'focused':
        return mode === 'intelligence' || researchPhase !== 'idle' ? 'presenting' : 'curious';
      default:
        return mode === 'intelligence' || researchPhase !== 'idle' ? 'presenting' : 'neutral';
    }
  }

  private resolveCoordinatedBlend(ctx: CharacterUpdateContext): {
    mood: CharacterMood;
    poseTemplate: PoseTemplateId;
    blend: ExpressionBlend;
  } {
    const { elapsed, faceState, isSpeaking, mode, researchPhase, expressionBlend } = ctx;

    if (faceState === 'listening' && this.lastFaceState !== 'listening') {
      this.activeMood = 'listening';
      this.moodEnteredAt = elapsed;
    }

    const incomingMood = this.mapEmotionToMood(
      expressionBlend?.primary,
      faceState,
      mode,
      researchPhase
    );

    if (isSpeaking || faceState === 'understanding' || faceState === 'thinking' || faceState === 'listening') {
      this.lastActiveSpeechAt = elapsed;
      if (incomingMood !== this.activeMood) {
        this.activeMood = incomingMood;
        this.moodEnteredAt = elapsed;
      }
      if (expressionBlend) {
        this.lastEmittedBlend = {
          primary: expressionBlend.primary,
          secondary: expressionBlend.secondary ?? null,
          secondaryWeight: expressionBlend.secondaryWeight ?? 0.24,
          intensity: expressionBlend.intensity ?? 0.92,
          deliveryTone: expressionBlend.deliveryTone,
        };
      }
    } else if (expressionBlend?.primary && expressionBlend.primary !== 'neutral') {
      if (incomingMood !== this.activeMood) {
        this.activeMood = incomingMood;
        this.moodEnteredAt = elapsed;
      }
    }

    const cfg = MOOD_TABLE[this.activeMood];
    const idleAge = elapsed - Math.max(this.moodEnteredAt, this.lastActiveSpeechAt);

    // Gentle mood decay back to calm/neutral after quiet idle so character doesn't hold intense spikes forever
    if (
      faceState === 'idle' &&
      !isSpeaking &&
      this.activeMood !== 'neutral' &&
      this.activeMood !== 'presenting' &&
      cfg.holdDurationSec > 0 &&
      idleAge > cfg.holdDurationSec
    ) {
      this.activeMood = mode === 'intelligence' ? 'presenting' : 'neutral';
      this.moodEnteredAt = elapsed;
    }

    const finalCfg = MOOD_TABLE[this.activeMood];
    this.lastFaceState = faceState;

    if (expressionBlend) {
      this.blendScratch.primary = expressionBlend.primary;
      this.blendScratch.secondary = expressionBlend.secondary ?? null;
      this.blendScratch.secondaryWeight = expressionBlend.secondaryWeight ?? 0.22;
      this.blendScratch.intensity = expressionBlend.intensity ?? 0.92;
      this.blendScratch.deliveryTone = expressionBlend.deliveryTone;
      return {
        mood: this.activeMood,
        poseTemplate: finalCfg.poseTemplate,
        blend: this.blendScratch,
      };
    }

    // Smooth carryover mood softly decaying during post-speech pause
    const fadeOut =
      faceState === 'idle' && this.lastEmittedBlend && finalCfg.holdDurationSec > 0
        ? Math.max(0.55, 1 - idleAge / Math.max(1, finalCfg.holdDurationSec * 1.4))
        : 0.92;

    this.blendScratch.primary =
      faceState === 'idle' && this.lastEmittedBlend && this.activeMood !== 'neutral'
        ? this.lastEmittedBlend.primary
        : finalCfg.defaultEmotion;
    this.blendScratch.secondary = null;
    this.blendScratch.secondaryWeight = 0;
    this.blendScratch.intensity = fadeOut;
    this.blendScratch.deliveryTone = this.lastEmittedBlend?.deliveryTone;

    return {
      mood: this.activeMood,
      poseTemplate: finalCfg.poseTemplate,
      blend: this.blendScratch,
    };
  }

  update(rig: RobotRigHandles, ctx: CharacterUpdateContext): CharacterAnimationOutput {
    const coordinated = this.resolveCoordinatedBlend(ctx);

    const animResult = this.spatialCtrl.update(rig, {
      dt: ctx.dt,
      elapsed: ctx.elapsed,
      mode: ctx.mode,
      researchPhase: ctx.researchPhase,
      faceState: ctx.faceState,
      expressionBlend: coordinated.blend,
      poseTemplate: coordinated.poseTemplate,
      isSpeaking: ctx.isSpeaking,
      acknowledgmentNonce: ctx.acknowledgmentNonce,
      presenterPosture: ctx.presenterPosture,
      focus: ctx.focus,
      envelope: ctx.envelope,
      targetWorldPos: ctx.targetWorldPos,
      secondaryTargetWorldPos: ctx.secondaryTargetWorldPos,
      hasActive3DSelection: ctx.hasActive3DSelection,
      isComparingObjects: ctx.isComparingObjects,
      reducedMotion: ctx.reducedMotion,
      animationIntensity: ctx.expressionAnimation.animationIntensity / 100,
      idleIntensity: ctx.expressionAnimation.idleIntensity / 100,
      presenterGestureIntensity: ctx.expressionAnimation.presenterGestureIntensity / 100,
      presenterGesturesEnabled: ctx.interaction.presenterGesturesEnabled,
    });

    const gaze = this.gazeCtrl.update(rig, {
      dt: ctx.dt,
      elapsed: ctx.elapsed,
      mode: ctx.mode,
      researchPhase: ctx.researchPhase,
      faceState: ctx.faceState,
      expressionBlend: coordinated.blend,
      isSpeaking: ctx.isSpeaking,
      acknowledgmentNonce: ctx.acknowledgmentNonce,
      pointerNorm: ctx.pointerNorm,
      pointerActive: ctx.pointerActive,
      lastPointerMoveAt: ctx.lastPointerMoveAt,
      contentGlanceSide: ctx.contentGlanceSide,
      contentGlanceNonce: ctx.contentGlanceNonce,
      selectionGlanceNonce: ctx.selectionGlanceNonce,
      selectionGlanceSide: ctx.selectionGlanceSide,
      researchGlanceSide: animResult.researchGlanceSide,
      emphasisHold: ctx.envelope.emphasisHold,
      reducedMotion: ctx.reducedMotion,
      cameraPosition: ctx.cameraPosition,
      animationIntensity: ctx.expressionAnimation.animationIntensity / 100,
      idleIntensity: ctx.expressionAnimation.idleIntensity / 100,
      presenterGesturesEnabled: ctx.interaction.presenterGesturesEnabled,
      gestureHeadYaw: animResult.gestureHeadYaw,
      gestureHeadPitch: animResult.gestureHeadPitch,
      gestureHeadRoll: animResult.gestureHeadRoll,
      gestureHeadNod: animResult.gestureHeadNod,
      gesturePupilX: animResult.gesturePupilX,
      gesturePupilY: animResult.gesturePupilY,
      gestureGlanceSide: animResult.gestureGlanceSide,
      moodBlinkScale: MOOD_TABLE[coordinated.mood].blinkFrequencyScale,
    });

    this.headCtrl.update(rig, {
      dt: ctx.dt,
      elapsed: ctx.elapsed,
      faceState: ctx.faceState,
      expressionBlend: coordinated.blend,
      behaviorContext: ctx.envelope.behaviorContext,
      speechAmplitude: ctx.speechAmplitude,
      isSpeaking: ctx.isSpeaking,
      reducedMotion: ctx.reducedMotion,
      gaze,
      facialIntensity: ctx.expressionAnimation.facialIntensity / 100,
      animationIntensity: ctx.expressionAnimation.animationIntensity / 100,
    });

    return animResult;
  }
}
