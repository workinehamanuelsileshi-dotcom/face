import {
  CommunicationState,
  CompanionEmotion,
  ExpressionBlend,
} from '../types';

export interface EmojiExpressionPose {
  eyeScaleX: number;
  eyeScaleY: number;
  leftEyeSquint: number;   // 0 = open orb, 1 = crescent squint (^_^ or XD)
  rightEyeSquint: number;  // allows playful wink!
  pupilScale: number;
  sparkleWeight: number;   // 0..1 star/glint boost on excited/happy
  browLeftY: number;
  browRightY: number;
  browLeftRotZ: number;
  browRightRotZ: number;
  mouthMode: 'curve' | 'open_grin' | 'o_shape';
  mouthSmileCurve: number; // + smile, 0 flat, - frown (-1.2 .. +1.4)
  mouthWidth: number;
  mouthOpenAmount: number; // 0..1 for open grin or O-shape
  mouthSkewZ: number;
  teethVisible: number;    // 0..1
  tongueOut: number;       // 0..1 (laughs & playful tongue poke)
  tongueSideOffset: number;// 0 centered, +0.04 playful cheek poke
  blushIntensity: number;  // 0..1 warm blushing cheeks
  tearFlow: number;        // 0..1 animated 3D tears
  bodySquashY: number;     // >1 tall pop, <1 squash anticipation
  headTiltZ: number;
  headPitch: number;
  floatHeightOffset: number;
}

const NEUTRAL_POSE: EmojiExpressionPose = {
  eyeScaleX: 1.0,
  eyeScaleY: 1.0,
  leftEyeSquint: 0,
  rightEyeSquint: 0,
  pupilScale: 1.0,
  sparkleWeight: 0,
  browLeftY: 0,
  browRightY: 0,
  browLeftRotZ: 0,
  browRightRotZ: 0,
  mouthMode: 'curve',
  mouthSmileCurve: 0.22,
  mouthWidth: 0.94,
  mouthOpenAmount: 0,
  mouthSkewZ: 0,
  teethVisible: 0,
  tongueOut: 0,
  tongueSideOffset: 0,
  blushIntensity: 0.08,
  tearFlow: 0,
  bodySquashY: 1.0,
  headTiltZ: 0,
  headPitch: 0,
  floatHeightOffset: 0,
};

export const EMOJI_EXPRESSION_POSES: Record<CompanionEmotion, EmojiExpressionPose> = {
  neutral: NEUTRAL_POSE,
  calm: {
    ...NEUTRAL_POSE,
    eyeScaleX: 1.02,
    eyeScaleY: 0.88,
    leftEyeSquint: 0.12,
    rightEyeSquint: 0.12,
    browLeftY: 0.008,
    browRightY: 0.008,
    mouthSmileCurve: 0.56,
    mouthWidth: 1.04,
    blushIntensity: 0.22,
    headTiltZ: 0.03,
    headPitch: 0.015,
  },
  happy: {
    ...NEUTRAL_POSE,
    eyeScaleX: 1.08,
    eyeScaleY: 0.94,
    leftEyeSquint: 0.22,
    rightEyeSquint: 0.22,
    pupilScale: 1.1,
    sparkleWeight: 0.45,
    browLeftY: 0.018,
    browRightY: 0.018,
    browLeftRotZ: 0.08,
    browRightRotZ: -0.08,
    mouthMode: 'curve',
    mouthSmileCurve: 1.18,
    mouthWidth: 1.2,
    blushIntensity: 0.48,
    bodySquashY: 1.02,
    headTiltZ: 0.04,
    headPitch: -0.02,
    floatHeightOffset: 0.015,
  },
  // Distinct from happy: squinted crescent eyes + wide open laughing mouth with teeth + tongue
  laughing: {
    ...NEUTRAL_POSE,
    eyeScaleX: 1.12,
    eyeScaleY: 0.4,
    leftEyeSquint: 1.0,
    rightEyeSquint: 1.0,
    sparkleWeight: 0.8,
    browLeftY: 0.026,
    browRightY: 0.026,
    browLeftRotZ: 0.14,
    browRightRotZ: -0.14,
    mouthMode: 'open_grin',
    mouthSmileCurve: 1.38,
    mouthWidth: 1.32,
    mouthOpenAmount: 0.96,
    teethVisible: 0.95,
    tongueOut: 0.85,
    blushIntensity: 0.68,
    bodySquashY: 1.06,
    headTiltZ: 0.075,
    headPitch: -0.06,
    floatHeightOffset: 0.035,
  },
  amused: {
    ...NEUTRAL_POSE,
    eyeScaleX: 1.05,
    eyeScaleY: 0.88,
    leftEyeSquint: 0.15,
    rightEyeSquint: 0.42,
    browLeftY: 0.004,
    browRightY: 0.026,
    browLeftRotZ: 0.05,
    browRightRotZ: -0.18,
    mouthSmileCurve: 1.05,
    mouthWidth: 1.14,
    mouthSkewZ: 0.14,
    blushIntensity: 0.36,
    headTiltZ: 0.085,
    headPitch: -0.02,
  },
  // Expressive wink + cheeky angled grin + subtle playful tongue poke
  playful: {
    ...NEUTRAL_POSE,
    eyeScaleX: 1.08,
    eyeScaleY: 0.96,
    leftEyeSquint: 0.0,
    rightEyeSquint: 0.96,
    pupilScale: 1.12,
    sparkleWeight: 0.55,
    browLeftY: 0.016,
    browRightY: 0.028,
    browLeftRotZ: 0.08,
    browRightRotZ: -0.22,
    mouthMode: 'open_grin',
    mouthSmileCurve: 1.15,
    mouthWidth: 1.12,
    mouthOpenAmount: 0.46,
    mouthSkewZ: 0.12,
    tongueOut: 0.92,
    tongueSideOffset: 0.036,
    blushIntensity: 0.44,
    bodySquashY: 1.03,
    headTiltZ: 0.11,
    headPitch: -0.03,
    floatHeightOffset: 0.02,
  },
  excited: {
    ...NEUTRAL_POSE,
    eyeScaleX: 1.14,
    eyeScaleY: 1.18,
    pupilScale: 1.2,
    sparkleWeight: 1.0,
    browLeftY: 0.03,
    browRightY: 0.03,
    browLeftRotZ: 0.14,
    browRightRotZ: -0.14,
    mouthMode: 'open_grin',
    mouthSmileCurve: 1.32,
    mouthWidth: 1.28,
    mouthOpenAmount: 0.82,
    teethVisible: 0.9,
    tongueOut: 0.4,
    blushIntensity: 0.56,
    bodySquashY: 1.07,
    headTiltZ: 0.04,
    headPitch: -0.045,
    floatHeightOffset: 0.045,
  },
  surprised: {
    ...NEUTRAL_POSE,
    eyeScaleX: 1.14,
    eyeScaleY: 1.24,
    pupilScale: 1.12,
    sparkleWeight: 0.45,
    browLeftY: 0.036,
    browRightY: 0.036,
    browLeftRotZ: 0.14,
    browRightRotZ: -0.14,
    mouthMode: 'o_shape',
    mouthSmileCurve: 0,
    mouthWidth: 0.62,
    mouthOpenAmount: 0.65,
    blushIntensity: 0.2,
    bodySquashY: 1.06,
    headTiltZ: -0.03,
    headPitch: -0.06,
    floatHeightOffset: 0.03,
  },
  // Distinct from surprised: huge saucer eyes, pinpoint pupils, extreme brows, tall jaw-drop mouth
  shocked: {
    ...NEUTRAL_POSE,
    eyeScaleX: 1.24,
    eyeScaleY: 1.36,
    pupilScale: 0.66,
    sparkleWeight: 0.25,
    browLeftY: 0.048,
    browRightY: 0.048,
    browLeftRotZ: 0.22,
    browRightRotZ: -0.22,
    mouthMode: 'o_shape',
    mouthSmileCurve: -0.2,
    mouthWidth: 0.78,
    mouthOpenAmount: 1.0,
    blushIntensity: 0.06,
    bodySquashY: 1.11,
    headTiltZ: -0.045,
    headPitch: -0.085,
    floatHeightOffset: 0.048,
  },
  curious: {
    ...NEUTRAL_POSE,
    eyeScaleX: 1.05,
    eyeScaleY: 1.12,
    pupilScale: 1.12,
    sparkleWeight: 0.35,
    browLeftY: -0.002,
    browRightY: 0.032,
    browLeftRotZ: 0.02,
    browRightRotZ: -0.2,
    mouthSmileCurve: 0.36,
    mouthWidth: 0.86,
    mouthSkewZ: 0.08,
    blushIntensity: 0.18,
    headTiltZ: 0.13,
    headPitch: -0.028,
  },
  thinking: {
    ...NEUTRAL_POSE,
    eyeScaleX: 1.0,
    eyeScaleY: 0.9,
    pupilScale: 0.95,
    browLeftY: -0.01,
    browRightY: 0.022,
    browLeftRotZ: -0.14,
    browRightRotZ: -0.1,
    mouthSmileCurve: 0.06,
    mouthWidth: 0.76,
    mouthSkewZ: 0.09,
    blushIntensity: 0.06,
    headTiltZ: 0.065,
    headPitch: -0.045,
  },
  confused: {
    ...NEUTRAL_POSE,
    eyeScaleX: 1.02,
    eyeScaleY: 0.96,
    leftEyeSquint: 0.18,
    rightEyeSquint: 0,
    browLeftY: -0.014,
    browRightY: 0.028,
    browLeftRotZ: -0.22,
    browRightRotZ: -0.18,
    mouthSmileCurve: -0.18,
    mouthWidth: 0.74,
    mouthSkewZ: -0.18,
    blushIntensity: 0.1,
    headTiltZ: -0.13,
    headPitch: 0.018,
  },
  concerned: {
    ...NEUTRAL_POSE,
    eyeScaleX: 1.0,
    eyeScaleY: 0.9,
    browLeftY: 0.012,
    browRightY: 0.012,
    browLeftRotZ: -0.28,
    browRightRotZ: 0.28,
    mouthSmileCurve: -0.62,
    mouthWidth: 0.84,
    blushIntensity: 0.08,
    bodySquashY: 0.97,
    headTiltZ: -0.055,
    headPitch: 0.042,
    floatHeightOffset: -0.012,
  },
  sad: {
    ...NEUTRAL_POSE,
    eyeScaleX: 0.96,
    eyeScaleY: 0.8,
    pupilScale: 1.08,
    browLeftY: 0.014,
    browRightY: 0.014,
    browLeftRotZ: -0.36,
    browRightRotZ: 0.36,
    mouthSmileCurve: -0.96,
    mouthWidth: 0.82,
    blushIntensity: 0.1,
    bodySquashY: 0.95,
    headTiltZ: -0.07,
    headPitch: 0.065,
    floatHeightOffset: -0.025,
  },
  // Large expressive pleading eyes + active animated 3D tears + quivering frown
  crying: {
    ...NEUTRAL_POSE,
    eyeScaleX: 1.06,
    eyeScaleY: 0.72,
    leftEyeSquint: 0.34,
    rightEyeSquint: 0.34,
    pupilScale: 1.18,
    sparkleWeight: 0.65,
    browLeftY: 0.018,
    browRightY: 0.018,
    browLeftRotZ: -0.42,
    browRightRotZ: 0.42,
    mouthMode: 'open_grin',
    mouthSmileCurve: -1.12,
    mouthWidth: 0.82,
    mouthOpenAmount: 0.42,
    blushIntensity: 0.4,
    tearFlow: 1.0,
    bodySquashY: 0.93,
    headTiltZ: -0.085,
    headPitch: 0.08,
    floatHeightOffset: -0.032,
  },
  angry: {
    ...NEUTRAL_POSE,
    eyeScaleX: 1.04,
    eyeScaleY: 0.76,
    pupilScale: 0.86,
    browLeftY: -0.018,
    browRightY: -0.018,
    browLeftRotZ: 0.42,
    browRightRotZ: -0.42,
    mouthSmileCurve: -0.84,
    mouthWidth: 0.92,
    blushIntensity: 0.32,
    bodySquashY: 0.96,
    headTiltZ: 0,
    headPitch: 0.06,
  },
  sleepy: {
    ...NEUTRAL_POSE,
    eyeScaleX: 1.04,
    eyeScaleY: 0.28,
    leftEyeSquint: 0.65,
    rightEyeSquint: 0.65,
    pupilScale: 0.9,
    browLeftY: -0.008,
    browRightY: -0.008,
    browLeftRotZ: -0.1,
    browRightRotZ: 0.1,
    mouthMode: 'o_shape',
    mouthSmileCurve: 0,
    mouthWidth: 0.46,
    mouthOpenAmount: 0.38,
    blushIntensity: 0.25,
    bodySquashY: 0.95,
    headTiltZ: 0.085,
    headPitch: 0.075,
    floatHeightOffset: -0.022,
  },
  embarrassed: {
    ...NEUTRAL_POSE,
    eyeScaleX: 1.04,
    eyeScaleY: 0.78,
    leftEyeSquint: 0.24,
    rightEyeSquint: 0.24,
    pupilScale: 1.12,
    browLeftY: 0.016,
    browRightY: 0.016,
    browLeftRotZ: -0.26,
    browRightRotZ: 0.26,
    mouthSmileCurve: 0.52,
    mouthWidth: 0.78,
    mouthSkewZ: 0.16,
    blushIntensity: 1.0,
    bodySquashY: 0.97,
    headTiltZ: 0.12,
    headPitch: 0.055,
  },
  focused: {
    ...NEUTRAL_POSE,
    eyeScaleX: 0.99,
    eyeScaleY: 0.95,
    browLeftY: -0.004,
    browRightY: -0.004,
    browLeftRotZ: -0.1,
    browRightRotZ: 0.1,
    mouthSmileCurve: 0.22,
    mouthWidth: 0.9,
    headPitch: 0.018,
  },
  listening: {
    ...NEUTRAL_POSE,
    eyeScaleX: 1.04,
    eyeScaleY: 1.08,
    pupilScale: 1.08,
    browLeftY: 0.014,
    browRightY: 0.014,
    browLeftRotZ: 0.05,
    browRightRotZ: -0.05,
    mouthSmileCurve: 0.26,
    mouthWidth: 0.96,
    blushIntensity: 0.14,
    headTiltZ: -0.04,
    headPitch: 0.025,
  },
  speaking: {
    ...NEUTRAL_POSE,
    eyeScaleX: 1.02,
    eyeScaleY: 1.02,
    pupilScale: 1.04,
    browLeftY: 0.008,
    browRightY: 0.008,
    browLeftRotZ: 0.04,
    browRightRotZ: -0.04,
    mouthSmileCurve: 0.36,
    mouthWidth: 1.0,
    blushIntensity: 0.16,
    headTiltZ: 0.018,
    headPitch: -0.01,
  },
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function resolveEmojiExpressionPose(
  blend?: ExpressionBlend | null,
  fallbackState: CommunicationState = 'idle',
  facialIntensityScale: number = 1.0
): EmojiExpressionPose {
  const defaultEmotion: CompanionEmotion =
    fallbackState === 'listening'
      ? 'listening'
      : fallbackState === 'thinking'
      ? 'thinking'
      : fallbackState === 'understanding'
      ? 'curious'
      : fallbackState === 'speaking'
      ? 'speaking'
      : 'neutral';

  const primaryKey = blend?.primary || defaultEmotion;
  const primary = EMOJI_EXPRESSION_POSES[primaryKey] || EMOJI_EXPRESSION_POSES.neutral;
  const secondaryKey = blend?.secondary;
  const secondaryWeight =
    secondaryKey && secondaryKey !== primaryKey
      ? Math.max(0, Math.min(0.45, blend?.secondaryWeight ?? 0.22))
      : 0;
  const secondary =
    secondaryKey && EMOJI_EXPRESSION_POSES[secondaryKey]
      ? EMOJI_EXPRESSION_POSES[secondaryKey]
      : primary;

  const baseIntensity = Math.max(0.4, Math.min(1.25, (blend?.intensity ?? 0.95) * facialIntensityScale));
  const mixNum = (key: keyof EmojiExpressionPose): number => {
    const pVal = primary[key] as number;
    const sVal = secondary[key] as number;
    const nVal = NEUTRAL_POSE[key] as number;
    return lerp(nVal, lerp(pVal, sVal, secondaryWeight), baseIntensity);
  };

  return {
    eyeScaleX: mixNum('eyeScaleX'),
    eyeScaleY: mixNum('eyeScaleY'),
    leftEyeSquint: Math.max(0, Math.min(1, mixNum('leftEyeSquint'))),
    rightEyeSquint: Math.max(0, Math.min(1, mixNum('rightEyeSquint'))),
    pupilScale: mixNum('pupilScale'),
    sparkleWeight: Math.max(0, Math.min(1, mixNum('sparkleWeight'))),
    browLeftY: mixNum('browLeftY'),
    browRightY: mixNum('browRightY'),
    browLeftRotZ: mixNum('browLeftRotZ'),
    browRightRotZ: mixNum('browRightRotZ'),
    mouthMode: primary.mouthMode,
    mouthSmileCurve: mixNum('mouthSmileCurve'),
    mouthWidth: mixNum('mouthWidth'),
    mouthOpenAmount: Math.max(0, Math.min(1, mixNum('mouthOpenAmount'))),
    mouthSkewZ: mixNum('mouthSkewZ'),
    teethVisible: Math.max(0, Math.min(1, mixNum('teethVisible'))),
    tongueOut: Math.max(0, Math.min(1, mixNum('tongueOut'))),
    tongueSideOffset: mixNum('tongueSideOffset'),
    blushIntensity: Math.max(0, Math.min(1, mixNum('blushIntensity'))),
    tearFlow: Math.max(0, Math.min(1, primary.tearFlow * Math.min(1.15, baseIntensity))),
    bodySquashY: mixNum('bodySquashY'),
    headTiltZ: mixNum('headTiltZ'),
    headPitch: mixNum('headPitch'),
    floatHeightOffset: mixNum('floatHeightOffset'),
  };
}
