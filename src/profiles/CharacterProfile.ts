import {
  AIVoiceName,
  CharacterProfile,
  CharacterProfileId,
  CharacterSpeakingContext,
  CharacterVoiceConfig,
  CompanionDeliveryTone,
  CompanionEmotion,
} from '../types';

export const DEFAULT_CHARACTER_PROFILE_ID: CharacterProfileId = 'face-ai-default';

const FEMALE_FALLBACK_HINTS = [
  'google us english',
  'samantha',
  'aria',
  'jenny',
  'ava',
  'allison',
  'victoria',
  'karen',
  'zira',
  'hazel',
  'susan',
  'kathy',
  'serena',
  'moira',
  'fiona',
  'tessa',
  'female',
];

const FEMALE_AVOID_HINTS = [
  'male',
  'david',
  'mark',
  'daniel',
  'alex',
  'fred',
  'george',
  'arthur',
  'oliver',
  'guy',
  'ryan',
  'christopher',
  'eric',
  'jacob',
  'steffan',
  'aaron',
  'rishi',
  'tom',
];

const MALE_FALLBACK_HINTS = [
  'google uk english male',
  'daniel',
  'alex',
  'guy',
  'ryan',
  'arthur',
  'oliver',
  'david',
  'mark',
  'aaron',
  'male',
];

const MALE_AVOID_HINTS = [
  'female',
  'samantha',
  'aria',
  'jenny',
  'ava',
  'allison',
  'victoria',
  'karen',
  'zira',
  'hazel',
  'susan',
];

const SHARED_MODE_PROSODY: CharacterVoiceConfig['modeProsody'] = {
  casual: {
    rateMult: 1.0,
    pitchOffset: 0.0,
    styleHint: 'warm, relaxed, naturally conversational companion',
  },
  explaining: {
    rateMult: 0.96,
    pitchOffset: -0.02,
    styleHint: 'clear, articulate, engaging presenter pacing with thoughtful emphasis',
  },
  excited: {
    rateMult: 1.06,
    pitchOffset: 0.06,
    styleHint: 'bright, genuinely enthusiastic, upbeat and energized delivery',
  },
  humor: {
    rateMult: 1.02,
    pitchOffset: 0.03,
    styleHint: 'lighthearted, wryly amused with natural comedic timing',
  },
  playful: {
    rateMult: 1.04,
    pitchOffset: 0.05,
    styleHint: 'teasing, witty, upbeat and lively playful cadence',
  },
  serious: {
    rateMult: 0.93,
    pitchOffset: -0.04,
    styleHint: 'calm, empathetic, grounded, reassuring and steady without melodrama',
  },
  question: {
    rateMult: 1.01,
    pitchOffset: 0.04,
    styleHint: 'inquisitive, engaged, curious with gentle upward inflection',
  },
};

export const VOICE_IDENTITY_CATALOG: Record<AIVoiceName, CharacterVoiceConfig> = {
  Kore: {
    voiceName: 'Kore',
    gender: 'female',
    displayName: 'Kore (Warm & Clear)',
    fallbackVoiceHints: FEMALE_FALLBACK_HINTS,
    avoidedGenderHints: FEMALE_AVOID_HINTS,
    baseRate: 1.0,
    basePitch: 1.04,
    modeProsody: SHARED_MODE_PROSODY,
  },
  Zephyr: {
    voiceName: 'Zephyr',
    gender: 'female',
    displayName: 'Zephyr (Bright & Expressive)',
    fallbackVoiceHints: FEMALE_FALLBACK_HINTS,
    avoidedGenderHints: FEMALE_AVOID_HINTS,
    baseRate: 1.02,
    basePitch: 1.06,
    modeProsody: SHARED_MODE_PROSODY,
  },
  Puck: {
    voiceName: 'Puck',
    gender: 'male',
    displayName: 'Puck (Lively & Witty)',
    fallbackVoiceHints: MALE_FALLBACK_HINTS,
    avoidedGenderHints: MALE_AVOID_HINTS,
    baseRate: 1.02,
    basePitch: 0.98,
    modeProsody: SHARED_MODE_PROSODY,
  },
  Charon: {
    voiceName: 'Charon',
    gender: 'male',
    displayName: 'Charon (Composed & Grounded)',
    fallbackVoiceHints: MALE_FALLBACK_HINTS,
    avoidedGenderHints: MALE_AVOID_HINTS,
    baseRate: 0.98,
    basePitch: 0.94,
    modeProsody: SHARED_MODE_PROSODY,
  },
  Fenrir: {
    voiceName: 'Fenrir',
    gender: 'male',
    displayName: 'Fenrir (Bold & Resonant)',
    fallbackVoiceHints: MALE_FALLBACK_HINTS,
    avoidedGenderHints: MALE_AVOID_HINTS,
    baseRate: 0.99,
    basePitch: 0.92,
    modeProsody: SHARED_MODE_PROSODY,
  },
};

const CHARACTER_PROFILES: Record<CharacterProfileId, CharacterProfile> = {
  'face-ai-default': {
    id: 'face-ai-default',
    label: 'Original Face',
    implemented: true,
    voice: VOICE_IDENTITY_CATALOG.Kore,
    expression: {
      expressivenessScale: 1.0,
      neutralSmileBias: 0.16,
      blinkRangeMs: [2800, 5600],
    },
    animation: {
      headFollowIntensity: 0.72,
      gestureEnergy: 1.0,
      postureLeanScale: 1.0,
    },
    personality: {
      identityName: 'FACE AI',
      tagline: 'Minimal matte-white AI companion with expressive glossy eyes, subtle wit, and structured 3D explanations.',
      coreTraits: ['intelligent', 'friendly', 'thoughtful', 'confident', 'playful when fitting', 'emotionally responsive'],
      humorStyle: 'light observational wit, clever callbacks, and balanced banter',
      neverClaimHumanFeelings: true,
    },
    interactionStyle: {
      companionSummary: 'Close-up expressive eye-contact companion with natural banter, upper-body poise, and nuanced reactions.',
      explainerSummary: 'Structured 3D visual teacher breaking down concepts with synchronized cards, gestures, and diagrams.',
      supportsDirectEyeLock: true,
    },
    defaultPreferences: {
      personality: {
        humor: 55,
        playfulness: 52,
        energy: 64,
        warmth: 72,
        expressiveness: 68,
        formality: 38,
      },
      expressionAnimation: {
        facialIntensity: 72,
        animationIntensity: 70,
        reactionFrequency: 65,
        idleIntensity: 60,
        presenterGestureIntensity: 74,
      },
    },
  },
};

export const CHARACTER_PROFILE_LIST: CharacterProfile[] = [
  CHARACTER_PROFILES['face-ai-default'],
];

export function getAllCharacterProfiles(): CharacterProfile[] {
  return CHARACTER_PROFILE_LIST;
}

export function getCharacterProfile(
  profileId: CharacterProfileId = DEFAULT_CHARACTER_PROFILE_ID
): CharacterProfile {
  const candidate = CHARACTER_PROFILES[profileId];
  if (candidate && candidate.implemented) {
    return candidate;
  }
  return CHARACTER_PROFILES[DEFAULT_CHARACTER_PROFILE_ID];
}

export function resolveVoiceIdentity(
  requestedVoice?: string | null,
  profileId: CharacterProfileId = DEFAULT_CHARACTER_PROFILE_ID
): CharacterVoiceConfig {
  const profile = getCharacterProfile(profileId);
  if (requestedVoice && requestedVoice in VOICE_IDENTITY_CATALOG) {
    return VOICE_IDENTITY_CATALOG[requestedVoice as AIVoiceName];
  }
  return profile.voice;
}

export function resolveSpeakingContext(
  emotion?: CompanionEmotion | null,
  tone?: CompanionDeliveryTone | null
): CharacterSpeakingContext {
  if (tone === 'explaining' || tone === 'focused' || emotion === 'focused') {
    return 'explaining';
  }
  if (
    tone === 'concerned' ||
    emotion === 'concerned' ||
    emotion === 'sad' ||
    emotion === 'crying' ||
    emotion === 'angry'
  ) {
    return 'serious';
  }
  if (
    tone === 'excited' ||
    emotion === 'excited' ||
    tone === 'surprised' ||
    emotion === 'surprised' ||
    emotion === 'shocked'
  ) {
    return 'excited';
  }
  if (tone === 'playful' || emotion === 'playful' || emotion === 'embarrassed') {
    return 'playful';
  }
  if (
    tone === 'amused' ||
    tone === 'witty' ||
    emotion === 'amused' ||
    emotion === 'laughing'
  ) {
    return 'humor';
  }
  if (tone === 'curious' || emotion === 'curious') {
    return 'question';
  }
  return 'casual';
}
