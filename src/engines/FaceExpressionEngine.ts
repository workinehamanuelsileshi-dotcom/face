import {
  CommunicationState,
  CompanionEmotion,
  ExpressionBlend,
} from '../types';

export interface CommunicationStateConfig {
  id: CommunicationState;
  label: string;
  allowCursorTracking: boolean;
  followIntensity: number;
  headFollowScale: number;
  transitionMs: number;
  maxRangeScale: number;
  fixedOffsetX: number;
  fixedOffsetY: number;
  blinkIntervalRange: [number, number];
}

export const COMMUNICATION_STATE_CONFIGS: Record<
  CommunicationState,
  CommunicationStateConfig
> = {
  idle: {
    id: 'idle',
    label: '',
    allowCursorTracking: true,
    followIntensity: 0.72,
    headFollowScale: 0.24,
    transitionMs: 140,
    maxRangeScale: 0.85,
    fixedOffsetX: 0,
    fixedOffsetY: 0,
    blinkIntervalRange: [2900, 5800],
  },
  listening: {
    id: 'listening',
    label: 'Listening',
    allowCursorTracking: false,
    followIntensity: 0,
    headFollowScale: 0.16,
    transitionMs: 160,
    maxRangeScale: 0.65,
    fixedOffsetX: 0,
    fixedOffsetY: -0.8,
    blinkIntervalRange: [3000, 5600],
  },
  thinking: {
    id: 'thinking',
    label: 'Thinking',
    allowCursorTracking: false,
    followIntensity: 0,
    headFollowScale: 0.22,
    transitionMs: 360,
    maxRangeScale: 0.82,
    fixedOffsetX: 0,
    fixedOffsetY: 0,
    blinkIntervalRange: [2500, 5000],
  },
  understanding: {
    id: 'understanding',
    label: 'Understanding',
    allowCursorTracking: false,
    followIntensity: 0,
    headFollowScale: 0.2,
    transitionMs: 180,
    maxRangeScale: 0.72,
    fixedOffsetX: 0,
    fixedOffsetY: 0.5,
    blinkIntervalRange: [2400, 4800],
  },
  speaking: {
    id: 'speaking',
    label: 'Speaking',
    allowCursorTracking: false,
    followIntensity: 0,
    headFollowScale: 0.16,
    transitionMs: 220,
    maxRangeScale: 0.65,
    fixedOffsetX: 0,
    fixedOffsetY: 0,
    blinkIntervalRange: [2400, 4800],
  },
};

export function getCommunicationStateConfig(
  state: CommunicationState
): CommunicationStateConfig {
  return COMMUNICATION_STATE_CONFIGS[state] || COMMUNICATION_STATE_CONFIGS.idle;
}

export interface FacialExpressionProfile {
  eyeScaleX: number;
  eyeScaleY: number;
  eyeAsymmetry: number;     // positive makes right eye slightly wider than left (amused wink-hint)
  pupilScale: number;
  browLeftY: number;        // delta around 0.114
  browRightY: number;
  browLeftRotZ: number;     // - raises inner corner (concerned), + tilts outer up (amused/curious)
  browRightRotZ: number;
  mouthCurveScaleX: number;
  mouthCurveScaleY: number; // + smile, 0 flat, - subtle sympathetic downturn
  mouthCurvePosY: number;   // delta around -0.072
  mouthCurveRotZ: number;   // slight smirk tilt for amused/confused
  speakingWidthBias: number;
  headTiltZ: number;
  headPitchBias: number;
  collarGlowBias: number;
}

export const FACIAL_EXPRESSION_PROFILES: Record<
  CompanionEmotion,
  FacialExpressionProfile
> = {
  neutral: {
    eyeScaleX: 1.0,
    eyeScaleY: 1.0,
    eyeAsymmetry: 0,
    pupilScale: 1.0,
    browLeftY: 0,
    browRightY: 0,
    browLeftRotZ: 0,
    browRightRotZ: 0,
    mouthCurveScaleX: 0.98,
    mouthCurveScaleY: 0.76,
    mouthCurvePosY: 0,
    mouthCurveRotZ: 0,
    speakingWidthBias: 1.0,
    headTiltZ: 0,
    headPitchBias: 0,
    collarGlowBias: 0,
  },
  happy: {
    eyeScaleX: 1.04,
    eyeScaleY: 0.92,
    eyeAsymmetry: 0,
    pupilScale: 1.05,
    browLeftY: 0.005,
    browRightY: 0.005,
    browLeftRotZ: 0.04,
    browRightRotZ: -0.04,
    mouthCurveScaleX: 1.14,
    mouthCurveScaleY: 1.18,
    mouthCurvePosY: 0.002,
    mouthCurveRotZ: 0,
    speakingWidthBias: 1.12,
    headTiltZ: 0.015,
    headPitchBias: -0.01,
    collarGlowBias: 0.08,
  },
  amused: {
    eyeScaleX: 1.05,
    eyeScaleY: 0.87,
    eyeAsymmetry: 0.05,
    pupilScale: 1.04,
    browLeftY: 0.003,
    browRightY: 0.01,
    browLeftRotZ: 0.04,
    browRightRotZ: -0.1,
    mouthCurveScaleX: 1.12,
    mouthCurveScaleY: 1.14,
    mouthCurvePosY: 0.002,
    mouthCurveRotZ: 0.085,
    speakingWidthBias: 1.14,
    headTiltZ: 0.042,
    headPitchBias: -0.014,
    collarGlowBias: 0.1,
  },
  surprised: {
    eyeScaleX: 1.05,
    eyeScaleY: 1.11,
    eyeAsymmetry: 0,
    pupilScale: 1.12,
    browLeftY: 0.014,
    browRightY: 0.014,
    browLeftRotZ: 0.08,
    browRightRotZ: -0.08,
    mouthCurveScaleX: 0.72,
    mouthCurveScaleY: 0.25,
    mouthCurvePosY: -0.004,
    mouthCurveRotZ: 0,
    speakingWidthBias: 0.92,
    headTiltZ: -0.016,
    headPitchBias: -0.032,
    collarGlowBias: 0.14,
  },
  curious: {
    eyeScaleX: 1.02,
    eyeScaleY: 1.04,
    eyeAsymmetry: 0.025,
    pupilScale: 1.07,
    browLeftY: 0.002,
    browRightY: 0.011,
    browLeftRotZ: 0.02,
    browRightRotZ: -0.1,
    mouthCurveScaleX: 0.92,
    mouthCurveScaleY: 0.68,
    mouthCurvePosY: 0,
    mouthCurveRotZ: 0.035,
    speakingWidthBias: 1.02,
    headTiltZ: 0.055,
    headPitchBias: -0.018,
    collarGlowBias: 0.08,
  },
  thinking: {
    eyeScaleX: 0.99,
    eyeScaleY: 0.94,
    eyeAsymmetry: -0.02,
    pupilScale: 0.98,
    browLeftY: -0.003,
    browRightY: 0.006,
    browLeftRotZ: -0.06,
    browRightRotZ: -0.05,
    mouthCurveScaleX: 0.85,
    mouthCurveScaleY: 0.38,
    mouthCurvePosY: -0.001,
    mouthCurveRotZ: 0.04,
    speakingWidthBias: 0.95,
    headTiltZ: 0.028,
    headPitchBias: -0.022,
    collarGlowBias: 0.06,
  },
  confused: {
    eyeScaleX: 1.0,
    eyeScaleY: 0.96,
    eyeAsymmetry: -0.04,
    pupilScale: 1.03,
    browLeftY: -0.004,
    browRightY: 0.01,
    browLeftRotZ: -0.1,
    browRightRotZ: -0.09,
    mouthCurveScaleX: 0.82,
    mouthCurveScaleY: 0.12,
    mouthCurvePosY: -0.003,
    mouthCurveRotZ: -0.075,
    speakingWidthBias: 0.94,
    headTiltZ: -0.062,
    headPitchBias: 0.01,
    collarGlowBias: 0.05,
  },
  concerned: {
    eyeScaleX: 1.0,
    eyeScaleY: 0.92,
    eyeAsymmetry: 0,
    pupilScale: 1.02,
    browLeftY: 0.002,
    browRightY: 0.002,
    browLeftRotZ: -0.15,
    browRightRotZ: 0.15,
    mouthCurveScaleX: 0.84,
    mouthCurveScaleY: -0.34,
    mouthCurvePosY: -0.005,
    mouthCurveRotZ: 0,
    speakingWidthBias: 0.91,
    headTiltZ: -0.032,
    headPitchBias: 0.026,
    collarGlowBias: 0.04,
  },
  excited: {
    eyeScaleX: 1.04,
    eyeScaleY: 1.08,
    eyeAsymmetry: 0,
    pupilScale: 1.1,
    browLeftY: 0.011,
    browRightY: 0.011,
    browLeftRotZ: 0.07,
    browRightRotZ: -0.07,
    mouthCurveScaleX: 1.22,
    mouthCurveScaleY: 1.32,
    mouthCurvePosY: 0.003,
    mouthCurveRotZ: 0,
    speakingWidthBias: 1.18,
    headTiltZ: 0.022,
    headPitchBias: -0.024,
    collarGlowBias: 0.16,
  },
  focused: {
    eyeScaleX: 0.99,
    eyeScaleY: 0.95,
    eyeAsymmetry: 0,
    pupilScale: 0.98,
    browLeftY: -0.002,
    browRightY: -0.002,
    browLeftRotZ: -0.06,
    browRightRotZ: 0.06,
    mouthCurveScaleX: 0.92,
    mouthCurveScaleY: 0.48,
    mouthCurvePosY: 0,
    mouthCurveRotZ: 0,
    speakingWidthBias: 0.98,
    headTiltZ: 0,
    headPitchBias: 0.012,
    collarGlowBias: 0.06,
  },
  listening: {
    eyeScaleX: 1.02,
    eyeScaleY: 1.04,
    eyeAsymmetry: 0,
    pupilScale: 1.05,
    browLeftY: 0.007,
    browRightY: 0.007,
    browLeftRotZ: 0.03,
    browRightRotZ: -0.03,
    mouthCurveScaleX: 0.98,
    mouthCurveScaleY: 0.72,
    mouthCurvePosY: 0,
    mouthCurveRotZ: 0,
    speakingWidthBias: 1.0,
    headTiltZ: -0.018,
    headPitchBias: 0.014,
    collarGlowBias: 0.12,
  },
  speaking: {
    eyeScaleX: 1.01,
    eyeScaleY: 1.0,
    eyeAsymmetry: 0,
    pupilScale: 1.03,
    browLeftY: 0.004,
    browRightY: 0.004,
    browLeftRotZ: 0.02,
    browRightRotZ: -0.02,
    mouthCurveScaleX: 1.04,
    mouthCurveScaleY: 0.92,
    mouthCurvePosY: 0,
    mouthCurveRotZ: 0,
    speakingWidthBias: 1.04,
    headTiltZ: 0.01,
    headPitchBias: -0.006,
    collarGlowBias: 0.08,
  },
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function resolveBlendedExpressionProfile(
  blend?: ExpressionBlend | null,
  fallbackState: CommunicationState = 'idle'
): FacialExpressionProfile {
  const defaultEmotion: CompanionEmotion =
    fallbackState === 'listening'
      ? 'listening'
      : fallbackState === 'thinking'
      ? 'thinking'
      : fallbackState === 'understanding'
      ? 'happy'
      : fallbackState === 'speaking'
      ? 'speaking'
      : 'neutral';

  const primaryKey = blend?.primary || defaultEmotion;
  const primary = FACIAL_EXPRESSION_PROFILES[primaryKey] || FACIAL_EXPRESSION_PROFILES.neutral;
  const secondaryKey = blend?.secondary;
  const secondaryWeight =
    secondaryKey && secondaryKey !== primaryKey
      ? Math.max(0, Math.min(0.5, blend?.secondaryWeight ?? 0.25))
      : 0;
  const secondary =
    secondaryKey && FACIAL_EXPRESSION_PROFILES[secondaryKey]
      ? FACIAL_EXPRESSION_PROFILES[secondaryKey]
      : primary;

  const intensity = Math.max(0.45, Math.min(1.15, blend?.intensity ?? 0.92));
  const neutral = FACIAL_EXPRESSION_PROFILES.neutral;

  const mixField = (key: keyof FacialExpressionProfile): number => {
    const combined = lerp(primary[key], secondary[key], secondaryWeight);
    return lerp(neutral[key], combined, intensity);
  };

  return {
    eyeScaleX: mixField('eyeScaleX'),
    eyeScaleY: mixField('eyeScaleY'),
    eyeAsymmetry: mixField('eyeAsymmetry'),
    pupilScale: mixField('pupilScale'),
    browLeftY: mixField('browLeftY'),
    browRightY: mixField('browRightY'),
    browLeftRotZ: mixField('browLeftRotZ'),
    browRightRotZ: mixField('browRightRotZ'),
    mouthCurveScaleX: mixField('mouthCurveScaleX'),
    mouthCurveScaleY: mixField('mouthCurveScaleY'),
    mouthCurvePosY: mixField('mouthCurvePosY'),
    mouthCurveRotZ: mixField('mouthCurveRotZ'),
    speakingWidthBias: mixField('speakingWidthBias'),
    headTiltZ: mixField('headTiltZ'),
    headPitchBias: mixField('headPitchBias'),
    collarGlowBias: mixField('collarGlowBias'),
  };
}
