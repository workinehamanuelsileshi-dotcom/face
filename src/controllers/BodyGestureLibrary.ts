import * as THREE from 'three';

export type BodyGestureCategory =
  | 'friendly'
  | 'conversational'
  | 'presenter'
  | 'emotional'
  | 'listening'
  | 'idle';

export type BodyGestureId =
  // Friendly
  | 'wave_hello'
  | 'wave_goodbye'
  | 'welcome_arm'
  | 'friendly_open_arm'
  | 'greeting_head_tilt'
  // Conversational
  | 'open_palm_explain'
  | 'one_hand_emphasis'
  | 'both_hands_explain'
  | 'gentle_nod'
  | 'question_head_tilt'
  | 'subtle_torso_shift'
  // Presenter
  | 'point_left'
  | 'point_right'
  | 'point_target'
  | 'introduce_chart'
  | 'emphasize_number'
  | 'compare_alternating'
  | 'conclude_both_hands'
  | 'return_neutral'
  // Emotional
  | 'excited_bounce'
  | 'curious_tilt'
  | 'surprised_recoil'
  | 'subtle_celebrate'
  | 'reassuring_open_hand'
  | 'thoughtful_head'
  | 'acknowledgment_nod'
  // Listening
  | 'listen_attentive'
  | 'listen_nod'
  | 'listen_head_tilt'
  | 'listen_return_eye_contact'
  // Idle
  | 'relaxed_idle';

export type BodyChannel = 'torso' | 'leftArm' | 'rightArm' | 'head' | 'legs';

export const GesturePriority = {
  IDLE: 0,
  AMBIENT: 10,
  LISTENING_AMBIENT: 18,
  CONVERSATIONAL: 28,
  PRESENTER: 40,
  EMOTIONAL: 52,
  FRIENDLY: 64,
  INTERRUPTION_LISTENING: 95,
} as const;

export interface BodyGestureDefinition {
  id: BodyGestureId;
  category: BodyGestureCategory;
  priority: number;
  channels: readonly BodyChannel[];
  baseDuration: number; // seconds
  cooldown: number; // minimum seconds before repeating same gesture
  anticipationFrac: number;
  strokeFrac: number;
  holdFrac: number;
  recoveryFrac: number;
  /** If true, speech pauses hold the active pose rather than rushing recovery */
  holdThroughSpeechPause: boolean;
}

export interface FingerPose {
  leftThumbX: number;
  leftThumbZ: number;
  leftIndexX: number;
  leftIndexZ: number;
  leftFingersX: number;
  leftFingersZ: number;
  rightThumbX: number;
  rightThumbZ: number;
  rightIndexX: number;
  rightIndexZ: number;
  rightFingersX: number;
  rightFingersZ: number;
}

export interface BodyPoseFrame {
  torsoY: number;
  torsoPitch: number;
  torsoYaw: number;
  torsoRoll: number;
  bodyBounceY: number;
  leftLegPitch: number;
  rightLegPitch: number;

  leftShoulderX: number;
  leftShoulderY: number;
  leftShoulderZ: number;
  leftElbowX: number;
  leftElbowZ: number;
  leftWristX: number;
  leftWristY: number;
  leftWristZ: number;

  rightShoulderX: number;
  rightShoulderY: number;
  rightShoulderZ: number;
  rightElbowX: number;
  rightElbowZ: number;
  rightWristX: number;
  rightWristY: number;
  rightWristZ: number;

  fingers: FingerPose;

  // Coordinated head & gaze overlays (applied smoothly through GazeTrackingController / HeadAlignmentController)
  headYawOffset: number;
  headPitchOffset: number;
  headRollOffset: number;
  headNodOffset: number;
  pupilOffsetX: number;
  pupilOffsetY: number;
  glanceSide: 'left' | 'right' | 'center';
  activeHandSide: 'left' | 'right' | 'both' | 'none';
  tetherCapable: boolean;
}

export type PoseTemplateId =
  | 'upright_warm'
  | 'attentive_listen'
  | 'curious_lean'
  | 'thoughtful_poise'
  | 'enthusiastic_lift'
  | 'gentle_empathy'
  | 'presenter_ready';

export interface PoseTemplateSpec {
  id: PoseTemplateId;
  torsoPitch: number;
  torsoYaw: number;
  torsoRoll: number;
  torsoY: number;
  shoulderSpreadDelta: number;
  shoulderForwardX: number;
  elbowBendDelta: number;
  headPitchBias: number;
  headRollBias: number;
}

export const POSE_TEMPLATES: Record<PoseTemplateId, PoseTemplateSpec> = {
  upright_warm: {
    id: 'upright_warm',
    torsoPitch: 0.008,
    torsoYaw: 0,
    torsoRoll: 0,
    torsoY: 0,
    shoulderSpreadDelta: 0,
    shoulderForwardX: -0.04,
    elbowBendDelta: 0,
    headPitchBias: 0,
    headRollBias: 0,
  },
  attentive_listen: {
    id: 'attentive_listen',
    torsoPitch: 0.032,
    torsoYaw: 0,
    torsoRoll: -0.012,
    torsoY: 0,
    shoulderSpreadDelta: -0.01,
    shoulderForwardX: -0.055,
    elbowBendDelta: -0.04,
    headPitchBias: 0.012,
    headRollBias: -0.018,
  },
  curious_lean: {
    id: 'curious_lean',
    torsoPitch: 0.026,
    torsoYaw: 0.022,
    torsoRoll: 0.018,
    torsoY: 0.002,
    shoulderSpreadDelta: 0.015,
    shoulderForwardX: -0.06,
    elbowBendDelta: -0.05,
    headPitchBias: -0.014,
    headRollBias: 0.042,
  },
  thoughtful_poise: {
    id: 'thoughtful_poise',
    torsoPitch: -0.014,
    torsoYaw: 0.028,
    torsoRoll: 0.015,
    torsoY: 0,
    shoulderSpreadDelta: -0.01,
    shoulderForwardX: -0.075,
    elbowBendDelta: -0.1,
    headPitchBias: -0.022,
    headRollBias: 0.032,
  },
  enthusiastic_lift: {
    id: 'enthusiastic_lift',
    torsoPitch: -0.018,
    torsoYaw: 0,
    torsoRoll: 0,
    torsoY: 0.006,
    shoulderSpreadDelta: 0.035,
    shoulderForwardX: -0.08,
    elbowBendDelta: -0.09,
    headPitchBias: -0.016,
    headRollBias: 0.016,
  },
  gentle_empathy: {
    id: 'gentle_empathy',
    torsoPitch: 0.028,
    torsoYaw: 0,
    torsoRoll: -0.015,
    torsoY: -0.002,
    shoulderSpreadDelta: -0.015,
    shoulderForwardX: -0.065,
    elbowBendDelta: -0.06,
    headPitchBias: 0.02,
    headRollBias: -0.032,
  },
  presenter_ready: {
    id: 'presenter_ready',
    torsoPitch: 0.012,
    torsoYaw: 0.02,
    torsoRoll: 0,
    torsoY: 0.002,
    shoulderSpreadDelta: 0.022,
    shoulderForwardX: -0.07,
    elbowBendDelta: -0.08,
    headPitchBias: -0.006,
    headRollBias: 0,
  },
};

export interface GestureEvaluationParams {
  /** Normalized progression 0..1 across full gesture cycle */
  progress: number;
  /** Raw accumulated time within gesture (for waves / alternating arcs) */
  elapsedInGesture: number;
  /** Preferred side derived from 3D stage target or conversational alternation */
  side: 'left' | 'right';
  /** Normalized elevation (-0.3..0.6) & horizontal spread (0.15..0.5) toward 3D target */
  targetElev: number;
  targetSpread: number;
  targetYaw: number;
  /** Secondary target yaw difference during comparisons */
  secondaryTargetYaw: number;
  /** Intensity multiplier (0.2..1.25) honoring user settings and reducedMotion */
  intensity: number;
  /** Seeded subtle variation (-1..1) so consecutive plays never feel robotic */
  variation: number;
  /** True when vocal speech is currently active */
  isSpeaking: boolean;
  /** True during natural vocal pause while holding mid-explanation */
  isSpeechPaused: boolean;
}

export const BODY_GESTURE_DEFINITIONS: Record<BodyGestureId, BodyGestureDefinition> = {
  // Friendly
  wave_hello: {
    id: 'wave_hello',
    category: 'friendly',
    priority: GesturePriority.FRIENDLY,
    channels: ['leftArm', 'torso', 'head'],
    baseDuration: 1.9,
    cooldown: 2.2,
    anticipationFrac: 0.1,
    strokeFrac: 0.24,
    holdFrac: 0.44,
    recoveryFrac: 0.22,
    holdThroughSpeechPause: false,
  },
  wave_goodbye: {
    id: 'wave_goodbye',
    category: 'friendly',
    priority: GesturePriority.FRIENDLY,
    channels: ['rightArm', 'torso', 'head'],
    baseDuration: 2.05,
    cooldown: 2.4,
    anticipationFrac: 0.1,
    strokeFrac: 0.24,
    holdFrac: 0.44,
    recoveryFrac: 0.22,
    holdThroughSpeechPause: false,
  },
  welcome_arm: {
    id: 'welcome_arm',
    category: 'friendly',
    priority: GesturePriority.FRIENDLY - 4,
    channels: ['rightArm', 'torso'],
    baseDuration: 1.65,
    cooldown: 2.0,
    anticipationFrac: 0.11,
    strokeFrac: 0.27,
    holdFrac: 0.34,
    recoveryFrac: 0.28,
    holdThroughSpeechPause: true,
  },
  friendly_open_arm: {
    id: 'friendly_open_arm',
    category: 'friendly',
    priority: GesturePriority.FRIENDLY - 2,
    channels: ['leftArm', 'rightArm', 'torso'],
    baseDuration: 1.75,
    cooldown: 2.2,
    anticipationFrac: 0.11,
    strokeFrac: 0.26,
    holdFrac: 0.36,
    recoveryFrac: 0.27,
    holdThroughSpeechPause: true,
  },
  greeting_head_tilt: {
    id: 'greeting_head_tilt',
    category: 'friendly',
    priority: GesturePriority.CONVERSATIONAL + 4,
    channels: ['head', 'torso'],
    baseDuration: 1.35,
    cooldown: 1.8,
    anticipationFrac: 0.1,
    strokeFrac: 0.28,
    holdFrac: 0.34,
    recoveryFrac: 0.28,
    holdThroughSpeechPause: false,
  },

  // Conversational
  open_palm_explain: {
    id: 'open_palm_explain',
    category: 'conversational',
    priority: GesturePriority.CONVERSATIONAL,
    channels: ['rightArm', 'torso'],
    baseDuration: 1.6,
    cooldown: 1.1,
    anticipationFrac: 0.1,
    strokeFrac: 0.26,
    holdFrac: 0.36,
    recoveryFrac: 0.28,
    holdThroughSpeechPause: true,
  },
  one_hand_emphasis: {
    id: 'one_hand_emphasis',
    category: 'conversational',
    priority: GesturePriority.CONVERSATIONAL + 6,
    channels: ['rightArm', 'torso'],
    baseDuration: 1.45,
    cooldown: 1.1,
    anticipationFrac: 0.12,
    strokeFrac: 0.24,
    holdFrac: 0.38,
    recoveryFrac: 0.26,
    holdThroughSpeechPause: true,
  },
  both_hands_explain: {
    id: 'both_hands_explain',
    category: 'conversational',
    priority: GesturePriority.CONVERSATIONAL + 4,
    channels: ['leftArm', 'rightArm', 'torso'],
    baseDuration: 1.8,
    cooldown: 1.4,
    anticipationFrac: 0.1,
    strokeFrac: 0.26,
    holdFrac: 0.38,
    recoveryFrac: 0.26,
    holdThroughSpeechPause: true,
  },
  gentle_nod: {
    id: 'gentle_nod',
    category: 'conversational',
    priority: GesturePriority.CONVERSATIONAL - 2,
    channels: ['head'],
    baseDuration: 0.85,
    cooldown: 1.2,
    anticipationFrac: 0.1,
    strokeFrac: 0.32,
    holdFrac: 0.2,
    recoveryFrac: 0.38,
    holdThroughSpeechPause: false,
  },
  question_head_tilt: {
    id: 'question_head_tilt',
    category: 'conversational',
    priority: GesturePriority.CONVERSATIONAL + 8,
    channels: ['head', 'torso'],
    baseDuration: 1.65,
    cooldown: 1.8,
    anticipationFrac: 0.1,
    strokeFrac: 0.28,
    holdFrac: 0.38,
    recoveryFrac: 0.24,
    holdThroughSpeechPause: true,
  },
  subtle_torso_shift: {
    id: 'subtle_torso_shift',
    category: 'conversational',
    priority: GesturePriority.AMBIENT + 4,
    channels: ['torso', 'legs'],
    baseDuration: 2.1,
    cooldown: 2.6,
    anticipationFrac: 0.12,
    strokeFrac: 0.32,
    holdFrac: 0.28,
    recoveryFrac: 0.28,
    holdThroughSpeechPause: true,
  },

  // Presenter
  point_left: {
    id: 'point_left',
    category: 'presenter',
    priority: GesturePriority.PRESENTER,
    channels: ['leftArm', 'torso', 'head'],
    baseDuration: 1.75,
    cooldown: 1.2,
    anticipationFrac: 0.11,
    strokeFrac: 0.24,
    holdFrac: 0.4,
    recoveryFrac: 0.25,
    holdThroughSpeechPause: true,
  },
  point_right: {
    id: 'point_right',
    category: 'presenter',
    priority: GesturePriority.PRESENTER,
    channels: ['rightArm', 'torso', 'head'],
    baseDuration: 1.75,
    cooldown: 1.2,
    anticipationFrac: 0.11,
    strokeFrac: 0.24,
    holdFrac: 0.4,
    recoveryFrac: 0.25,
    holdThroughSpeechPause: true,
  },
  point_target: {
    id: 'point_target',
    category: 'presenter',
    priority: GesturePriority.PRESENTER + 4,
    channels: ['leftArm', 'rightArm', 'torso', 'head'],
    baseDuration: 1.8,
    cooldown: 1.1,
    anticipationFrac: 0.11,
    strokeFrac: 0.24,
    holdFrac: 0.41,
    recoveryFrac: 0.24,
    holdThroughSpeechPause: true,
  },
  introduce_chart: {
    id: 'introduce_chart',
    category: 'presenter',
    priority: GesturePriority.PRESENTER + 2,
    channels: ['rightArm', 'torso', 'head'],
    baseDuration: 1.85,
    cooldown: 1.5,
    anticipationFrac: 0.1,
    strokeFrac: 0.27,
    holdFrac: 0.38,
    recoveryFrac: 0.25,
    holdThroughSpeechPause: true,
  },
  emphasize_number: {
    id: 'emphasize_number',
    category: 'presenter',
    priority: GesturePriority.PRESENTER + 6,
    channels: ['leftArm', 'rightArm', 'torso', 'head'],
    baseDuration: 1.8,
    cooldown: 1.4,
    anticipationFrac: 0.11,
    strokeFrac: 0.22,
    holdFrac: 0.45,
    recoveryFrac: 0.22,
    holdThroughSpeechPause: true,
  },
  compare_alternating: {
    id: 'compare_alternating',
    category: 'presenter',
    priority: GesturePriority.PRESENTER + 8,
    channels: ['leftArm', 'rightArm', 'torso', 'head'],
    baseDuration: 2.85,
    cooldown: 1.6,
    anticipationFrac: 0.08,
    strokeFrac: 0.18,
    holdFrac: 0.56,
    recoveryFrac: 0.18,
    holdThroughSpeechPause: true,
  },
  conclude_both_hands: {
    id: 'conclude_both_hands',
    category: 'presenter',
    priority: GesturePriority.PRESENTER + 5,
    channels: ['leftArm', 'rightArm', 'torso', 'head'],
    baseDuration: 1.9,
    cooldown: 2.0,
    anticipationFrac: 0.1,
    strokeFrac: 0.26,
    holdFrac: 0.38,
    recoveryFrac: 0.26,
    holdThroughSpeechPause: true,
  },
  return_neutral: {
    id: 'return_neutral',
    category: 'presenter',
    priority: GesturePriority.CONVERSATIONAL,
    channels: ['leftArm', 'rightArm', 'torso', 'head', 'legs'],
    baseDuration: 0.9,
    cooldown: 0.5,
    anticipationFrac: 0,
    strokeFrac: 0.2,
    holdFrac: 0.1,
    recoveryFrac: 0.7,
    holdThroughSpeechPause: false,
  },

  // Emotional
  excited_bounce: {
    id: 'excited_bounce',
    category: 'emotional',
    priority: GesturePriority.EMOTIONAL + 4,
    channels: ['torso', 'legs', 'leftArm', 'rightArm'],
    baseDuration: 1.4,
    cooldown: 2.0,
    anticipationFrac: 0.12,
    strokeFrac: 0.28,
    holdFrac: 0.3,
    recoveryFrac: 0.3,
    holdThroughSpeechPause: false,
  },
  curious_tilt: {
    id: 'curious_tilt',
    category: 'emotional',
    priority: GesturePriority.EMOTIONAL,
    channels: ['head', 'torso'],
    baseDuration: 1.7,
    cooldown: 1.6,
    anticipationFrac: 0.1,
    strokeFrac: 0.26,
    holdFrac: 0.4,
    recoveryFrac: 0.24,
    holdThroughSpeechPause: true,
  },
  surprised_recoil: {
    id: 'surprised_recoil',
    category: 'emotional',
    priority: GesturePriority.EMOTIONAL + 8,
    channels: ['torso', 'legs', 'leftArm', 'rightArm', 'head'],
    baseDuration: 1.35,
    cooldown: 2.2,
    anticipationFrac: 0.06,
    strokeFrac: 0.2,
    holdFrac: 0.38,
    recoveryFrac: 0.36,
    holdThroughSpeechPause: false,
  },
  subtle_celebrate: {
    id: 'subtle_celebrate',
    category: 'emotional',
    priority: GesturePriority.EMOTIONAL + 6,
    channels: ['leftArm', 'rightArm', 'torso', 'legs'],
    baseDuration: 1.75,
    cooldown: 2.4,
    anticipationFrac: 0.11,
    strokeFrac: 0.25,
    holdFrac: 0.36,
    recoveryFrac: 0.28,
    holdThroughSpeechPause: false,
  },
  reassuring_open_hand: {
    id: 'reassuring_open_hand',
    category: 'emotional',
    priority: GesturePriority.EMOTIONAL + 2,
    channels: ['rightArm', 'torso', 'head'],
    baseDuration: 1.75,
    cooldown: 1.8,
    anticipationFrac: 0.1,
    strokeFrac: 0.28,
    holdFrac: 0.34,
    recoveryFrac: 0.28,
    holdThroughSpeechPause: true,
  },
  thoughtful_head: {
    id: 'thoughtful_head',
    category: 'emotional',
    priority: GesturePriority.CONVERSATIONAL + 4,
    channels: ['head', 'torso'],
    baseDuration: 2.1,
    cooldown: 2.0,
    anticipationFrac: 0.1,
    strokeFrac: 0.28,
    holdFrac: 0.38,
    recoveryFrac: 0.24,
    holdThroughSpeechPause: true,
  },
  acknowledgment_nod: {
    id: 'acknowledgment_nod',
    category: 'emotional',
    priority: GesturePriority.EMOTIONAL + 5,
    channels: ['head', 'torso'],
    baseDuration: 0.85,
    cooldown: 0.8,
    anticipationFrac: 0.1,
    strokeFrac: 0.3,
    holdFrac: 0.22,
    recoveryFrac: 0.38,
    holdThroughSpeechPause: false,
  },

  // Listening
  listen_attentive: {
    id: 'listen_attentive',
    category: 'listening',
    priority: GesturePriority.INTERRUPTION_LISTENING,
    channels: ['torso', 'leftArm', 'rightArm', 'head', 'legs'],
    baseDuration: 1.4,
    cooldown: 0,
    anticipationFrac: 0,
    strokeFrac: 0.25,
    holdFrac: 0.75,
    recoveryFrac: 0,
    holdThroughSpeechPause: true,
  },
  listen_nod: {
    id: 'listen_nod',
    category: 'listening',
    priority: GesturePriority.INTERRUPTION_LISTENING + 1,
    channels: ['head'],
    baseDuration: 0.72,
    cooldown: 1.9,
    anticipationFrac: 0.08,
    strokeFrac: 0.32,
    holdFrac: 0.22,
    recoveryFrac: 0.38,
    holdThroughSpeechPause: false,
  },
  listen_head_tilt: {
    id: 'listen_head_tilt',
    category: 'listening',
    priority: GesturePriority.LISTENING_AMBIENT + 6,
    channels: ['head'],
    baseDuration: 1.8,
    cooldown: 2.8,
    anticipationFrac: 0.1,
    strokeFrac: 0.28,
    holdFrac: 0.36,
    recoveryFrac: 0.26,
    holdThroughSpeechPause: true,
  },
  listen_return_eye_contact: {
    id: 'listen_return_eye_contact',
    category: 'listening',
    priority: GesturePriority.INTERRUPTION_LISTENING + 2,
    channels: ['head', 'torso'],
    baseDuration: 0.75,
    cooldown: 0.5,
    anticipationFrac: 0,
    strokeFrac: 0.38,
    holdFrac: 0.32,
    recoveryFrac: 0.3,
    holdThroughSpeechPause: false,
  },

  // Idle
  relaxed_idle: {
    id: 'relaxed_idle',
    category: 'idle',
    priority: GesturePriority.IDLE,
    channels: ['torso', 'leftArm', 'rightArm', 'head', 'legs'],
    baseDuration: 1.0,
    cooldown: 0,
    anticipationFrac: 0,
    strokeFrac: 0.3,
    holdFrac: 0.7,
    recoveryFrac: 0,
    holdThroughSpeechPause: false,
  },
};

function easeInOutCubic(t: number): number {
  const x = THREE.MathUtils.clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutCubic(t: number): number {
  const x = THREE.MathUtils.clamp(t, 0, 1);
  return 1 - Math.pow(1 - x, 3);
}

export interface FourPhaseShape {
  /** Signed intensity: briefly negative (-0.22..0) in anticipation, 0..1 through stroke -> hold -> recovery */
  weight: number;
  /** Unsigned 0..1 magnitude of active pose (0 during anticipation) */
  activeWeight: number;
  /** Anticipation 0..1 weight */
  anticipation: number;
  phase: 'anticipation' | 'stroke' | 'hold' | 'recovery';
}

export function evaluateFourPhaseEnvelope(
  def: BodyGestureDefinition,
  progress: number,
  out: FourPhaseShape
): FourPhaseShape {
  const p = THREE.MathUtils.clamp(progress, 0, 1);
  const aEnd = def.anticipationFrac;
  const sEnd = aEnd + def.strokeFrac;
  const hEnd = sEnd + def.holdFrac;

  if (aEnd > 0 && p < aEnd) {
    const local = p / aEnd;
    const anti = Math.sin(local * Math.PI);
    out.anticipation = anti;
    out.activeWeight = 0;
    out.weight = -0.2 * anti;
    out.phase = 'anticipation';
    return out;
  }

  if (p < sEnd && def.strokeFrac > 0) {
    const local = (p - aEnd) / def.strokeFrac;
    const eased = easeInOutCubic(local);
    out.anticipation = 0;
    out.activeWeight = eased;
    out.weight = eased;
    out.phase = 'stroke';
    return out;
  }

  if (p < hEnd) {
    out.anticipation = 0;
    out.activeWeight = 1;
    out.weight = 1;
    out.phase = 'hold';
    return out;
  }

  const rem = Math.max(0.0001, 1 - hEnd);
  const local = THREE.MathUtils.clamp((p - hEnd) / rem, 0, 1);
  const rec = 1 - easeOutCubic(local);
  out.anticipation = 0;
  out.activeWeight = rec;
  out.weight = rec;
  out.phase = 'recovery';
  return out;
}

export function createNeutralPose(out: BodyPoseFrame): BodyPoseFrame {
  out.torsoY = 0;
  out.torsoPitch = 0;
  out.torsoYaw = 0;
  out.torsoRoll = 0;
  out.bodyBounceY = 0;
  out.leftLegPitch = 0;
  out.rightLegPitch = 0;

  out.leftShoulderX = -0.04;
  out.leftShoulderY = 0;
  out.leftShoulderZ = -0.24;
  out.leftElbowX = -0.14;
  out.leftElbowZ = -0.05;
  out.leftWristX = -0.04;
  out.leftWristY = 0.05;
  out.leftWristZ = 0.06;

  out.rightShoulderX = -0.04;
  out.rightShoulderY = 0;
  out.rightShoulderZ = 0.24;
  out.rightElbowX = -0.14;
  out.rightElbowZ = 0.05;
  out.rightWristX = -0.04;
  out.rightWristY = -0.05;
  out.rightWristZ = -0.06;

  out.fingers.leftThumbX = -0.62;
  out.fingers.leftThumbZ = -0.16;
  out.fingers.leftIndexX = 0.14;
  out.fingers.leftIndexZ = 0.14;
  out.fingers.leftFingersX = 0.18;
  out.fingers.leftFingersZ = 0.22;

  out.fingers.rightThumbX = -0.62;
  out.fingers.rightThumbZ = 0.16;
  out.fingers.rightIndexX = 0.14;
  out.fingers.rightIndexZ = -0.14;
  out.fingers.rightFingersX = 0.18;
  out.fingers.rightFingersZ = -0.22;

  out.headYawOffset = 0;
  out.headPitchOffset = 0;
  out.headRollOffset = 0;
  out.headNodOffset = 0;
  out.pupilOffsetX = 0;
  out.pupilOffsetY = 0;
  out.glanceSide = 'center';
  out.activeHandSide = 'none';
  out.tetherCapable = false;
  return out;
}

/**
 * Applies a TalkingHead-inspired base stance template onto `out` without breaking
 * the minimalist white silhouette or adding jittery motion. Zero allocations.
 */
export function evaluatePoseTemplate(
  templateId: PoseTemplateId,
  intensity: number,
  out: BodyPoseFrame
): BodyPoseFrame {
  createNeutralPose(out);
  const spec = POSE_TEMPLATES[templateId] || POSE_TEMPLATES.upright_warm;
  const k = THREE.MathUtils.clamp(intensity, 0, 1.15);

  out.torsoY = spec.torsoY * k;
  out.torsoPitch = spec.torsoPitch * k;
  out.torsoYaw = spec.torsoYaw * k;
  out.torsoRoll = spec.torsoRoll * k;

  out.leftShoulderX = THREE.MathUtils.lerp(-0.04, spec.shoulderForwardX, k);
  out.rightShoulderX = THREE.MathUtils.lerp(-0.04, spec.shoulderForwardX, k);
  out.leftShoulderZ = -0.24 - spec.shoulderSpreadDelta * k;
  out.rightShoulderZ = 0.24 + spec.shoulderSpreadDelta * k;
  out.leftElbowX = -0.14 + spec.elbowBendDelta * k;
  out.rightElbowX = -0.14 + spec.elbowBendDelta * k;

  out.headPitchOffset = spec.headPitchBias * k;
  out.headRollOffset = spec.headRollBias * k;
  return out;
}

const _shapeScratch: FourPhaseShape = {
  weight: 0,
  activeWeight: 0,
  anticipation: 0,
  phase: 'hold',
};

/**
 * Populates `out` with an articulated 3D pose for `gestureId` at the requested phase/progress.
 * Respects exact pivot coordinates & Reference Image 2 proportions. Zero per-frame allocations.
 */
export function evaluateGesturePose(
  gestureId: BodyGestureId,
  params: GestureEvaluationParams,
  out: BodyPoseFrame
): BodyPoseFrame {
  createNeutralPose(out);
  const def = BODY_GESTURE_DEFINITIONS[gestureId];
  const env = evaluateFourPhaseEnvelope(def, params.progress, _shapeScratch);
  const amp = params.intensity * (1 + params.variation * 0.08);
  const w = env.activeWeight * amp;
  const anti = env.anticipation * amp;
  const pauseSoften = params.isSpeechPaused ? 0.85 : 1.0;
  const liveW = w * pauseSoften;
  const holdDrift =
    env.phase === 'hold' && !params.isSpeechPaused
      ? Math.sin(params.elapsedInGesture * 2.3) * 0.028 * amp
      : 0;

  switch (gestureId) {
    case 'relaxed_idle': {
      return out;
    }

    // ------------------------------------------------------------------
    // FRIENDLY GESTURES
    // ------------------------------------------------------------------
    case 'wave_hello': {
      // Exact Reference Image 2 signature left-arm raised open-palm wave beside head
      const waveSwing = params.isSpeechPaused
        ? 0
        : Math.sin(params.elapsedInGesture * 5.1) * 0.14 * env.activeWeight * amp;
      const lift = THREE.MathUtils.clamp(liveW, 0, 1.15);

      out.leftShoulderX = -0.04 - 0.05 * lift + 0.04 * anti;
      out.leftShoulderY = 0.06 * lift;
      out.leftShoulderZ = THREE.MathUtils.lerp(-0.24, -2.08, lift) + waveSwing * 0.24 + 0.05 * anti;
      out.leftElbowX = -0.14 + 0.09 * lift;
      out.leftElbowZ = THREE.MathUtils.lerp(-0.05, -0.96, lift) + waveSwing * 0.34;
      out.leftWristX = -0.04 + 0.08 * lift;
      out.leftWristY = THREE.MathUtils.lerp(0.05, 1.48, lift);
      out.leftWristZ = 0.06 * (1 - lift) + waveSwing * 0.26;

      // Splay thumb and fingers wide cleanly matching Image 2
      out.fingers.leftThumbX = THREE.MathUtils.lerp(-0.62, -0.84, lift);
      out.fingers.leftThumbZ = THREE.MathUtils.lerp(-0.16, -0.28, lift);
      out.fingers.leftIndexX = THREE.MathUtils.lerp(0.14, 0.08, lift);
      out.fingers.leftIndexZ = THREE.MathUtils.lerp(0.14, -0.06, lift);
      out.fingers.leftFingersX = THREE.MathUtils.lerp(0.18, -0.05, lift);
      out.fingers.leftFingersZ = THREE.MathUtils.lerp(0.22, -0.04, lift);

      out.torsoYaw = 0.045 * lift;
      out.torsoPitch = -0.014 * lift;
      out.headRollOffset = 0.055 * lift;
      out.headPitchOffset = -0.015 * lift;
      out.activeHandSide = 'left';
      break;
    }

    case 'wave_goodbye': {
      // Warm gentle farewell wave using opposite hand slightly softer and higher cadence
      const waveSwing = params.isSpeechPaused
        ? 0
        : Math.sin(params.elapsedInGesture * 4.2) * 0.13 * env.activeWeight * amp;
      const lift = THREE.MathUtils.clamp(liveW, 0, 1.15);

      out.rightShoulderX = -0.04 - 0.08 * lift + 0.04 * anti;
      out.rightShoulderY = -0.05 * lift;
      out.rightShoulderZ = THREE.MathUtils.lerp(0.24, 1.98, lift) + waveSwing * 0.24 - 0.05 * anti;
      out.rightElbowX = -0.14 + 0.08 * lift;
      out.rightElbowZ = THREE.MathUtils.lerp(0.05, 0.94, lift) + waveSwing * 0.34;
      out.rightWristX = -0.04 + 0.08 * lift;
      out.rightWristY = THREE.MathUtils.lerp(-0.05, -1.46, lift);
      out.rightWristZ = -0.06 * (1 - lift) + waveSwing * 0.26;

      out.fingers.rightThumbX = THREE.MathUtils.lerp(-0.62, -0.82, lift);
      out.fingers.rightThumbZ = THREE.MathUtils.lerp(0.16, 0.28, lift);
      out.fingers.rightIndexX = THREE.MathUtils.lerp(0.14, 0.08, lift);
      out.fingers.rightIndexZ = THREE.MathUtils.lerp(-0.14, 0.06, lift);
      out.fingers.rightFingersX = THREE.MathUtils.lerp(0.18, -0.05, lift);
      out.fingers.rightFingersZ = THREE.MathUtils.lerp(-0.22, 0.04, lift);

      out.torsoYaw = -0.04 * lift;
      out.headRollOffset = -0.065 * lift;
      out.headNodOffset = Math.sin(env.activeWeight * Math.PI) * 0.03 * amp;
      out.activeHandSide = 'right';
      break;
    }

    case 'welcome_arm': {
      const side = params.side;
      const lift = liveW;
      if (side === 'left') {
        out.leftShoulderX = -0.22 * lift + 0.04 * anti;
        out.leftShoulderZ = -0.24 - 0.34 * lift;
        out.leftElbowX = -0.14 - 0.42 * lift;
        out.leftWristY = 0.62 * lift;
        out.leftWristX = 0.16 * lift;
        out.fingers.leftIndexZ = 0.02;
        out.fingers.leftFingersZ = 0.06;
        out.torsoYaw = 0.05 * lift;
        out.activeHandSide = 'left';
      } else {
        out.rightShoulderX = -0.22 * lift + 0.04 * anti;
        out.rightShoulderZ = 0.24 + 0.34 * lift;
        out.rightElbowX = -0.14 - 0.42 * lift;
        out.rightWristY = -0.62 * lift;
        out.rightWristX = 0.16 * lift;
        out.fingers.rightIndexZ = -0.02;
        out.fingers.rightFingersZ = -0.06;
        out.torsoYaw = -0.05 * lift;
        out.activeHandSide = 'right';
      }
      out.torsoPitch = 0.022 * lift;
      out.headRollOffset = side === 'left' ? 0.035 * lift : -0.035 * lift;
      break;
    }

    case 'friendly_open_arm': {
      const lift = liveW;
      out.leftShoulderX = -0.22 * lift + 0.04 * anti + holdDrift * 0.4;
      out.leftShoulderZ = -0.24 - 0.36 * lift;
      out.leftElbowX = -0.14 - 0.44 * lift;
      out.leftWristY = 0.68 * lift;
      out.leftWristX = 0.15 * lift;
      out.fingers.leftIndexZ = 0.02;
      out.fingers.leftFingersZ = 0.04;

      out.rightShoulderX = -0.22 * lift + 0.04 * anti - holdDrift * 0.4;
      out.rightShoulderZ = 0.24 + 0.36 * lift;
      out.rightElbowX = -0.14 - 0.44 * lift;
      out.rightWristY = -0.68 * lift;
      out.rightWristX = 0.15 * lift;
      out.fingers.rightIndexZ = -0.02;
      out.fingers.rightFingersZ = -0.04;

      out.torsoPitch = 0.028 * lift;
      out.headRollOffset = 0.03 * amp * env.activeWeight;
      out.activeHandSide = 'both';
      break;
    }

    case 'greeting_head_tilt': {
      const tiltDir = params.variation >= 0 ? 1 : -1;
      out.headRollOffset = tiltDir * 0.095 * liveW;
      out.headPitchOffset = -0.02 * liveW + 0.015 * anti;
      out.headNodOffset = Math.sin(params.progress * Math.PI) * 0.035 * amp;
      out.torsoPitch = 0.016 * liveW;
      break;
    }

    // ------------------------------------------------------------------
    // CONVERSATIONAL GESTURES
    // ------------------------------------------------------------------
    case 'open_palm_explain': {
      const side = params.side;
      const lift = liveW;
      if (side === 'left') {
        out.leftShoulderX = -0.26 * lift + 0.04 * anti + holdDrift;
        out.leftShoulderZ = -0.24 - 0.28 * lift;
        out.leftElbowX = -0.14 - 0.48 * lift;
        out.leftWristX = 0.16 * lift;
        out.leftWristY = 0.56 * lift;
        out.fingers.leftIndexZ = 0.02;
        out.fingers.leftFingersZ = 0.05;
        out.torsoYaw = 0.04 * lift;
        out.activeHandSide = 'left';
      } else {
        out.rightShoulderX = -0.26 * lift + 0.04 * anti + holdDrift;
        out.rightShoulderZ = 0.24 + 0.28 * lift;
        out.rightElbowX = -0.14 - 0.48 * lift;
        out.rightWristX = 0.16 * lift;
        out.rightWristY = -0.56 * lift;
        out.fingers.rightIndexZ = -0.02;
        out.fingers.rightFingersZ = -0.05;
        out.torsoYaw = -0.04 * lift;
        out.activeHandSide = 'right';
      }
      out.torsoPitch = 0.016 * lift;
      break;
    }

    case 'one_hand_emphasis': {
      const side = params.side;
      const lift = liveW;
      const pulse = env.phase === 'stroke' ? 0.06 * Math.sin(params.progress * Math.PI * 2) : 0;
      if (side === 'left') {
        out.leftShoulderX = -0.34 * lift + 0.06 * anti + pulse;
        out.leftShoulderZ = -0.24 - 0.16 * lift;
        out.leftElbowX = -0.14 - 0.68 * lift;
        out.leftWristX = 0.2 * lift;
        out.leftWristY = 0.44 * lift;
        out.fingers.leftIndexZ = 0.04;
        out.fingers.leftFingersZ = 0.12;
        out.activeHandSide = 'left';
      } else {
        out.rightShoulderX = -0.34 * lift + 0.06 * anti + pulse;
        out.rightShoulderZ = 0.24 + 0.16 * lift;
        out.rightElbowX = -0.14 - 0.68 * lift;
        out.rightWristX = 0.2 * lift;
        out.rightWristY = -0.44 * lift;
        out.fingers.rightIndexZ = -0.04;
        out.fingers.rightFingersZ = -0.12;
        out.activeHandSide = 'right';
      }
      out.torsoPitch = -0.02 * lift;
      out.headNodOffset = Math.sin(env.activeWeight * Math.PI) * 0.032 * amp;
      break;
    }

    case 'both_hands_explain': {
      const lift = liveW;
      out.leftShoulderX = -0.28 * lift + 0.05 * anti + holdDrift * 0.5;
      out.leftShoulderZ = -0.24 - 0.2 * lift;
      out.leftElbowX = -0.14 - 0.54 * lift;
      out.leftWristX = 0.16 * lift;
      out.leftWristY = 0.54 * lift;
      out.fingers.leftIndexZ = 0.02;
      out.fingers.leftFingersZ = 0.05;

      out.rightShoulderX = -0.28 * lift + 0.05 * anti - holdDrift * 0.5;
      out.rightShoulderZ = 0.24 + 0.2 * lift;
      out.rightElbowX = -0.14 - 0.54 * lift;
      out.rightWristX = 0.16 * lift;
      out.rightWristY = -0.54 * lift;
      out.fingers.rightIndexZ = -0.02;
      out.fingers.rightFingersZ = -0.05;

      out.torsoPitch = 0.018 * lift;
      out.activeHandSide = 'both';
      break;
    }

    case 'gentle_nod': {
      const wave = Math.sin(params.progress * Math.PI * 2);
      out.headNodOffset = wave * 0.068 * amp;
      out.headPitchOffset = 0.02 * env.activeWeight * amp;
      break;
    }

    case 'question_head_tilt': {
      const tiltDir = params.variation >= 0 ? 1 : -1;
      out.headRollOffset = tiltDir * 0.115 * liveW;
      out.headPitchOffset = -0.028 * liveW;
      out.headYawOffset = tiltDir * 0.035 * liveW;
      out.torsoPitch = 0.022 * liveW;
      out.torsoYaw = tiltDir * 0.02 * liveW;
      break;
    }

    case 'subtle_torso_shift': {
      const dir = params.side === 'left' ? -1 : 1;
      out.torsoYaw = dir * 0.048 * liveW;
      out.torsoRoll = dir * -0.022 * liveW;
      out.leftLegPitch = dir * 0.02 * liveW;
      out.rightLegPitch = -dir * 0.02 * liveW;
      break;
    }

    // ------------------------------------------------------------------
    // PRESENTER GESTURES
    // ------------------------------------------------------------------
    case 'point_left':
    case 'point_right':
    case 'point_target': {
      const side: 'left' | 'right' =
        gestureId === 'point_left'
          ? 'left'
          : gestureId === 'point_right'
          ? 'right'
          : params.side;
      const lift = liveW;
      const elev = THREE.MathUtils.clamp(params.targetElev, -0.2, 0.52);
      const spread = THREE.MathUtils.clamp(params.targetSpread, 0.18, 0.46);
      const glanceEnvelope =
        env.phase === 'stroke' || env.phase === 'hold' ? env.activeWeight : env.activeWeight * 0.4;

      if (side === 'left') {
        out.leftShoulderX = -0.38 * lift - elev * 0.7 * lift + 0.07 * anti + holdDrift;
        out.leftShoulderZ = -0.24 - (0.1 + spread * 0.62) * lift;
        out.leftElbowX = -0.14 - 0.54 * lift;
        out.leftWristX = 0.22 * lift;
        out.leftWristY = 0.46 * lift;
        out.leftWristZ = -0.14 * lift;

        // Clear extended index finger while remaining fingers curl gently
        out.fingers.leftIndexX = -0.08 * lift;
        out.fingers.leftIndexZ = THREE.MathUtils.lerp(0.14, -0.18, lift);
        out.fingers.leftFingersZ = THREE.MathUtils.lerp(0.22, 0.74, lift);
        out.fingers.leftThumbX = -0.46;

        out.rightShoulderX = -0.07;
        out.rightShoulderZ = 0.24;
        out.rightElbowX = -0.22;

        out.torsoYaw =
          THREE.MathUtils.clamp(params.targetYaw < -0.02 ? params.targetYaw : -0.14, -0.26, -0.05) *
          lift;
        out.headYawOffset = -0.16 * glanceEnvelope * amp;
        out.pupilOffsetX = -0.01 * glanceEnvelope;
        out.glanceSide = glanceEnvelope > 0.2 ? 'left' : 'center';
        out.activeHandSide = 'left';
      } else {
        out.rightShoulderX = -0.38 * lift - elev * 0.7 * lift + 0.07 * anti + holdDrift;
        out.rightShoulderZ = 0.24 + (0.1 + spread * 0.62) * lift;
        out.rightElbowX = -0.14 - 0.54 * lift;
        out.rightWristX = 0.22 * lift;
        out.rightWristY = -0.46 * lift;
        out.rightWristZ = 0.14 * lift;

        out.fingers.rightIndexX = -0.08 * lift;
        out.fingers.rightIndexZ = THREE.MathUtils.lerp(-0.14, 0.18, lift);
        out.fingers.rightFingersZ = THREE.MathUtils.lerp(-0.22, -0.74, lift);
        out.fingers.rightThumbX = -0.46;

        out.leftShoulderX = -0.07;
        out.leftShoulderZ = -0.24;
        out.leftElbowX = -0.22;

        out.torsoYaw =
          THREE.MathUtils.clamp(params.targetYaw > 0.02 ? params.targetYaw : 0.14, 0.05, 0.26) *
          lift;
        out.headYawOffset = 0.16 * glanceEnvelope * amp;
        out.pupilOffsetX = 0.01 * glanceEnvelope;
        out.glanceSide = glanceEnvelope > 0.2 ? 'right' : 'center';
        out.activeHandSide = 'right';
      }
      out.torsoPitch = THREE.MathUtils.clamp(-elev * 0.07, -0.04, 0.025) * lift;
      out.tetherCapable = true;
      break;
    }

    case 'introduce_chart': {
      const side = params.side;
      const lift = liveW;
      const sweep = env.phase === 'stroke' ? (1 - params.progress) * 0.08 : 0;
      if (side === 'left') {
        out.leftShoulderX = -0.32 * lift + 0.06 * anti + holdDrift;
        out.leftShoulderZ = -0.24 - 0.36 * lift - sweep;
        out.leftElbowX = -0.14 - 0.46 * lift;
        out.leftWristX = 0.18 * lift;
        out.leftWristY = 0.64 * lift;
        out.fingers.leftIndexZ = -0.02;
        out.fingers.leftFingersZ = 0.02;
        out.torsoYaw = -0.11 * lift;
        out.headYawOffset = -0.12 * lift;
        out.pupilOffsetX = -0.008 * lift;
        out.glanceSide = lift > 0.25 ? 'left' : 'center';
        out.activeHandSide = 'left';
      } else {
        out.rightShoulderX = -0.32 * lift + 0.06 * anti + holdDrift;
        out.rightShoulderZ = 0.24 + 0.36 * lift + sweep;
        out.rightElbowX = -0.14 - 0.46 * lift;
        out.rightWristX = 0.18 * lift;
        out.rightWristY = -0.64 * lift;
        out.fingers.rightIndexZ = 0.02;
        out.fingers.rightFingersZ = -0.02;
        out.torsoYaw = 0.11 * lift;
        out.headYawOffset = 0.12 * lift;
        out.pupilOffsetX = 0.008 * lift;
        out.glanceSide = lift > 0.25 ? 'right' : 'center';
        out.activeHandSide = 'right';
      }
      out.torsoPitch = -0.018 * lift;
      out.tetherCapable = true;
      break;
    }

    case 'emphasize_number': {
      const lift = liveW;
      out.leftShoulderX = -0.34 * lift + 0.05 * anti;
      out.leftShoulderZ = -0.24 - 0.2 * lift;
      out.leftElbowX = -0.14 - 0.62 * lift;
      out.leftWristX = 0.18 * lift;
      out.leftWristY = 0.54 * lift;
      out.fingers.leftIndexZ = 0.04;
      out.fingers.leftFingersZ = 0.08;

      out.rightShoulderX = -0.34 * lift + 0.05 * anti;
      out.rightShoulderZ = 0.24 + 0.2 * lift;
      out.rightElbowX = -0.14 - 0.62 * lift;
      out.rightWristX = 0.18 * lift;
      out.rightWristY = -0.54 * lift;
      out.fingers.rightIndexZ = -0.04;
      out.fingers.rightFingersZ = -0.08;

      out.torsoPitch = -0.024 * lift;
      out.headPitchOffset = 0.018 * lift;
      out.headNodOffset = Math.sin(env.activeWeight * Math.PI * 0.5) * 0.04 * lift;
      out.activeHandSide = 'both';
      break;
    }

    case 'compare_alternating': {
      // Three deliberate sub-phases during the hold/stroke window:
      // 1) Item 1 (Left hand presents + head glances left)
      // 2) Item 2 (Right hand presents + head glances right)
      // 3) Balanced synthesis (Both palms open + return eye contact directly to user)
      const p = params.progress;
      const masterW = env.activeWeight * pauseSoften * amp;
      const leftPhase =
        p < 0.44
          ? easeInOutCubic(THREE.MathUtils.clamp((p - 0.06) / 0.2, 0, 1)) *
            (1 - easeInOutCubic(THREE.MathUtils.clamp((p - 0.36) / 0.12, 0, 1)) * 0.35)
          : 0.65 * masterW;
      const rightPhase =
        p < 0.36
          ? 0.15 * masterW
          : easeInOutCubic(THREE.MathUtils.clamp((p - 0.34) / 0.22, 0, 1));
      const bothFade = p > 0.72 ? easeInOutCubic(THREE.MathUtils.clamp((p - 0.72) / 0.18, 0, 1)) : 0;

      const lW = THREE.MathUtils.clamp(leftPhase * masterW, 0, 1.15);
      const rW = THREE.MathUtils.clamp(rightPhase * masterW, 0, 1.15);

      out.leftShoulderX = -0.04 - 0.34 * lW + 0.04 * anti;
      out.leftShoulderZ = -0.24 - 0.32 * lW;
      out.leftElbowX = -0.14 - 0.58 * lW;
      out.leftWristX = 0.16 * lW;
      out.leftWristY = 0.62 * lW;
      out.fingers.leftIndexZ = 0.02;
      out.fingers.leftFingersZ = 0.04;

      out.rightShoulderX = -0.04 - 0.34 * rW + 0.04 * anti;
      out.rightShoulderZ = 0.24 + 0.32 * rW;
      out.rightElbowX = -0.14 - 0.58 * rW;
      out.rightWristX = 0.16 * rW;
      out.rightWristY = -0.62 * rW;
      out.fingers.rightIndexZ = -0.02;
      out.fingers.rightFingersZ = -0.04;

      if (p < 0.42) {
        const g = THREE.MathUtils.clamp((p - 0.08) / 0.16, 0, 1);
        out.torsoYaw = -0.12 * g * masterW;
        out.headYawOffset = -0.15 * g * masterW;
        out.pupilOffsetX = -0.009 * g;
        out.glanceSide = 'left';
        out.activeHandSide = 'left';
      } else if (p < 0.76) {
        const g = THREE.MathUtils.clamp((p - 0.42) / 0.16, 0, 1);
        out.torsoYaw = THREE.MathUtils.lerp(-0.1, 0.12, g) * masterW;
        out.headYawOffset = THREE.MathUtils.lerp(-0.12, 0.15, g) * masterW;
        out.pupilOffsetX = THREE.MathUtils.lerp(-0.008, 0.009, g);
        out.glanceSide = 'right';
        out.activeHandSide = 'right';
      } else {
        // Return eyes and torso toward user to summarize comparison
        out.torsoYaw = 0.12 * (1 - bothFade) * masterW;
        out.headYawOffset = 0.14 * (1 - bothFade) * masterW;
        out.pupilOffsetX = 0.008 * (1 - bothFade);
        out.glanceSide = 'center';
        out.activeHandSide = 'both';
      }
      out.torsoPitch = -0.016 * masterW;
      break;
    }

    case 'conclude_both_hands': {
      const lift = liveW;
      // Smooth open synthesis sweeping slightly inward toward settled resting pose
      const inward = THREE.MathUtils.clamp((params.progress - 0.45) / 0.45, 0, 1);
      out.leftShoulderX = -0.24 * lift + 0.04 * anti;
      out.leftShoulderZ = -0.24 - 0.28 * lift * (1 - inward * 0.65);
      out.leftElbowX = -0.14 - 0.46 * lift;
      out.leftWristY = 0.5 * lift * (1 - inward * 0.4);
      out.leftWristX = 0.14 * lift;
      out.fingers.leftIndexZ = 0.02;
      out.fingers.leftFingersZ = 0.06;

      out.rightShoulderX = -0.24 * lift + 0.04 * anti;
      out.rightShoulderZ = 0.24 + 0.28 * lift * (1 - inward * 0.65);
      out.rightElbowX = -0.14 - 0.46 * lift;
      out.rightWristY = -0.5 * lift * (1 - inward * 0.4);
      out.rightWristX = 0.14 * lift;
      out.fingers.rightIndexZ = -0.02;
      out.fingers.rightFingersZ = -0.06;

      out.torsoPitch = 0.014 * lift;
      out.headNodOffset = Math.sin(params.progress * Math.PI) * 0.045 * amp;
      out.activeHandSide = 'both';
      break;
    }

    case 'return_neutral': {
      // Smooth composed settle returning everything toward rest
      return out;
    }

    // ------------------------------------------------------------------
    // EMOTIONAL GESTURES
    // ------------------------------------------------------------------
    case 'excited_bounce': {
      const bounceWave = Math.abs(Math.sin(params.progress * Math.PI * 2)) * env.activeWeight * amp;
      out.bodyBounceY = bounceWave * 0.032;
      out.leftLegPitch = bounceWave * 0.05;
      out.rightLegPitch = bounceWave * 0.05;
      out.torsoPitch = -0.02 * env.activeWeight * amp;

      out.leftShoulderX = -0.22 * liveW + 0.05 * anti;
      out.leftShoulderZ = -0.24 - 0.28 * liveW;
      out.leftElbowX = -0.14 - 0.42 * liveW;
      out.leftWristY = 0.36 * liveW;

      out.rightShoulderX = -0.22 * liveW + 0.05 * anti;
      out.rightShoulderZ = 0.24 + 0.28 * liveW;
      out.rightElbowX = -0.14 - 0.42 * liveW;
      out.rightWristY = -0.36 * liveW;

      out.headPitchOffset = -0.025 * env.activeWeight * amp;
      out.activeHandSide = 'both';
      break;
    }

    case 'curious_tilt': {
      const dir = params.variation >= 0 ? 1 : -1;
      out.headRollOffset = dir * 0.14 * liveW;
      out.headYawOffset = dir * 0.04 * liveW;
      out.headPitchOffset = -0.02 * liveW;
      out.torsoPitch = 0.042 * liveW;
      out.torsoYaw = dir * 0.04 * liveW;
      break;
    }

    case 'surprised_recoil': {
      const recoil = liveW;
      out.torsoPitch = -0.062 * recoil;
      out.bodyBounceY = Math.sin(env.activeWeight * Math.PI * 0.5) * 0.012 * amp;
      out.leftLegPitch = -0.035 * recoil;
      out.rightLegPitch = -0.035 * recoil;

      out.leftShoulderX = -0.2 * recoil;
      out.leftShoulderZ = -0.24 - 0.32 * recoil;
      out.leftElbowX = -0.14 - 0.54 * recoil;
      out.leftWristY = 0.48 * recoil;

      out.rightShoulderX = -0.2 * recoil;
      out.rightShoulderZ = 0.24 + 0.32 * recoil;
      out.rightElbowX = -0.14 - 0.54 * recoil;
      out.rightWristY = -0.48 * recoil;

      out.headPitchOffset = -0.038 * recoil;
      out.activeHandSide = 'both';
      break;
    }

    case 'subtle_celebrate': {
      const lift = liveW;
      const bounce = Math.sin(params.progress * Math.PI * 2) * 0.016 * env.activeWeight * amp;
      out.bodyBounceY = Math.max(0, bounce);

      out.leftShoulderX = -0.32 * lift + 0.05 * anti;
      out.leftShoulderZ = -0.24 - 0.68 * lift;
      out.leftElbowX = -0.14 - 0.68 * lift;
      out.leftWristY = 0.68 * lift;
      out.fingers.leftIndexZ = -0.04;
      out.fingers.leftFingersZ = 0.02;

      out.rightShoulderX = -0.32 * lift + 0.05 * anti;
      out.rightShoulderZ = 0.24 + 0.68 * lift;
      out.rightElbowX = -0.14 - 0.68 * lift;
      out.rightWristY = -0.68 * lift;
      out.fingers.rightIndexZ = 0.04;
      out.fingers.rightFingersZ = -0.02;

      out.torsoPitch = -0.02 * lift;
      out.headPitchOffset = -0.03 * lift;
      out.activeHandSide = 'both';
      break;
    }

    case 'reassuring_open_hand': {
      const lift = liveW;
      out.rightShoulderX = -0.22 * lift + 0.04 * anti;
      out.rightShoulderZ = 0.24 + 0.26 * lift;
      out.rightElbowX = -0.14 - 0.44 * lift;
      out.rightWristX = 0.18 * lift;
      out.rightWristY = -0.58 * lift;
      out.fingers.rightIndexZ = -0.02;
      out.fingers.rightFingersZ = -0.04;

      out.torsoPitch = 0.032 * lift;
      out.headRollOffset = 0.055 * lift;
      out.headNodOffset = Math.sin(params.progress * Math.PI) * 0.032 * amp;
      out.activeHandSide = 'right';
      break;
    }

    case 'thoughtful_head': {
      const lift = liveW;
      out.headYawOffset = 0.088 * lift;
      out.headPitchOffset = -0.042 * lift;
      out.headRollOffset = 0.045 * lift;
      out.pupilOffsetX = 0.008 * lift;
      out.pupilOffsetY = 0.005 * lift;
      out.torsoYaw = 0.032 * lift;
      out.torsoPitch = 0.018 * lift;
      break;
    }

    case 'acknowledgment_nod': {
      const wave = Math.sin(params.progress * Math.PI * 2);
      out.headNodOffset = wave * 0.072 * (1 - params.progress * 0.3) * amp;
      out.torsoPitch = 0.018 * env.activeWeight * amp;
      break;
    }

    // ------------------------------------------------------------------
    // LISTENING GESTURES
    // ------------------------------------------------------------------
    case 'listen_attentive': {
      // Attentive calm forward lean, relaxed arms, zero restlessness
      const wListen = THREE.MathUtils.clamp(env.activeWeight * amp, 0, 1);
      out.torsoPitch = 0.036 * wListen;
      out.headPitchOffset = 0.01 * wListen;
      out.glanceSide = 'center';
      break;
    }

    case 'listen_nod': {
      const nodWave = Math.sin(params.progress * Math.PI);
      out.headNodOffset = nodWave * 0.048 * amp;
      out.torsoPitch = 0.008 * nodWave * amp;
      out.glanceSide = 'center';
      break;
    }

    case 'listen_head_tilt': {
      const dir = params.variation >= 0 ? 1 : -1;
      out.headRollOffset = dir * 0.065 * liveW;
      out.headPitchOffset = 0.008 * liveW;
      out.glanceSide = 'center';
      break;
    }

    case 'listen_return_eye_contact': {
      out.headYawOffset = 0;
      out.headPitchOffset = 0;
      out.headRollOffset = 0;
      out.headNodOffset = Math.sin(params.progress * Math.PI) * 0.035 * amp;
      out.torsoPitch = 0.024 * env.activeWeight * amp;
      out.glanceSide = 'center';
      break;
    }
  }

  return out;
}
