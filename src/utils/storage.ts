import {
  CharacterProfileId,
  ExpressionAnimationPreferences,
  InteractionPreferences,
  PersonalityPreferences,
  Settings,
} from '../types';
import {
  DEFAULT_CHARACTER_PROFILE_ID,
  getCharacterProfile,
  VOICE_IDENTITY_CATALOG,
} from '../profiles/CharacterProfile';

const defaultCharacter = getCharacterProfile(DEFAULT_CHARACTER_PROFILE_ID);

export const DEFAULT_PERSONALITY: PersonalityPreferences = {
  ...defaultCharacter.defaultPreferences.personality,
};

export const DEFAULT_EXPRESSION_ANIMATION: ExpressionAnimationPreferences = {
  ...defaultCharacter.defaultPreferences.expressionAnimation,
};

export const DEFAULT_INTERACTION_PREFS: InteractionPreferences = {
  defaultMode: 'companion',
  autoModeSwitch: true,
  autoVisualExplain: true,
  presenterGesturesEnabled: true,
  visualPresentationStyle: 'balanced',
};

export const DEFAULT_SETTINGS: Settings = {
  characterId: DEFAULT_CHARACTER_PROFILE_ID,
  voiceSpeed: defaultCharacter.voice.baseRate,
  voiceVolume: 0.9,
  voiceExpressiveness: 70,
  autoListen: false,
  aiVoiceName: defaultCharacter.voice.voiceName,
  voiceOutputEnabled: true,
  personality: { ...DEFAULT_PERSONALITY },
  expressionAnimation: { ...DEFAULT_EXPRESSION_ANIMATION },
  interaction: { ...DEFAULT_INTERACTION_PREFS },
};

const STORAGE_KEY = 'face_ai_minimal_settings_v1';

function clampRange(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

export function normalizeSettings(raw: Partial<Settings> | null | undefined): Settings {
  const data = raw && typeof raw === 'object' ? raw : {};
  const validCharId: CharacterProfileId = DEFAULT_CHARACTER_PROFILE_ID;

  const profileDefaults = getCharacterProfile(validCharId).defaultPreferences;
  const aiVoiceName =
    data.aiVoiceName && data.aiVoiceName in VOICE_IDENTITY_CATALOG
      ? data.aiVoiceName
      : DEFAULT_SETTINGS.aiVoiceName;

  const p = data.personality || ({} as Partial<Settings['personality']>);
  const ea = data.expressionAnimation || ({} as Partial<Settings['expressionAnimation']>);
  const ix = data.interaction || ({} as Partial<Settings['interaction']>);

  return {
    characterId: validCharId,
    voiceSpeed: clampRange(data.voiceSpeed, 0.7, 1.45, DEFAULT_SETTINGS.voiceSpeed),
    voiceVolume: clampRange(data.voiceVolume, 0, 1, DEFAULT_SETTINGS.voiceVolume),
    voiceExpressiveness: clampRange(
      data.voiceExpressiveness,
      0,
      100,
      DEFAULT_SETTINGS.voiceExpressiveness
    ),
    autoListen: typeof data.autoListen === 'boolean' ? data.autoListen : DEFAULT_SETTINGS.autoListen,
    aiVoiceName,
    voiceOutputEnabled:
      typeof data.voiceOutputEnabled === 'boolean'
        ? data.voiceOutputEnabled
        : DEFAULT_SETTINGS.voiceOutputEnabled,
    personality: {
      humor: clampRange(p.humor, 0, 100, profileDefaults.personality.humor),
      playfulness: clampRange(p.playfulness, 0, 100, profileDefaults.personality.playfulness),
      energy: clampRange(p.energy, 0, 100, profileDefaults.personality.energy),
      warmth: clampRange(p.warmth, 0, 100, profileDefaults.personality.warmth),
      expressiveness: clampRange(
        p.expressiveness,
        0,
        100,
        profileDefaults.personality.expressiveness
      ),
      formality: clampRange(p.formality, 0, 100, profileDefaults.personality.formality),
    },
    expressionAnimation: {
      facialIntensity: clampRange(
        ea.facialIntensity,
        15,
        100,
        profileDefaults.expressionAnimation.facialIntensity
      ),
      animationIntensity: clampRange(
        ea.animationIntensity,
        15,
        100,
        profileDefaults.expressionAnimation.animationIntensity
      ),
      reactionFrequency: clampRange(
        ea.reactionFrequency,
        10,
        100,
        profileDefaults.expressionAnimation.reactionFrequency
      ),
      idleIntensity: clampRange(
        ea.idleIntensity,
        0,
        100,
        profileDefaults.expressionAnimation.idleIntensity
      ),
      presenterGestureIntensity: clampRange(
        ea.presenterGestureIntensity,
        10,
        100,
        profileDefaults.expressionAnimation.presenterGestureIntensity
      ),
    },
    interaction: {
      defaultMode:
        ix.defaultMode === 'intelligence' || ix.defaultMode === 'companion'
          ? ix.defaultMode
          : DEFAULT_SETTINGS.interaction.defaultMode,
      autoModeSwitch:
        typeof ix.autoModeSwitch === 'boolean'
          ? ix.autoModeSwitch
          : DEFAULT_SETTINGS.interaction.autoModeSwitch,
      autoVisualExplain:
        typeof ix.autoVisualExplain === 'boolean'
          ? ix.autoVisualExplain
          : DEFAULT_SETTINGS.interaction.autoVisualExplain,
      presenterGesturesEnabled:
        typeof ix.presenterGesturesEnabled === 'boolean'
          ? ix.presenterGesturesEnabled
          : DEFAULT_SETTINGS.interaction.presenterGesturesEnabled,
      visualPresentationStyle:
        ix.visualPresentationStyle === 'cinematic' ||
        ix.visualPresentationStyle === 'compact' ||
        ix.visualPresentationStyle === 'balanced'
          ? ix.visualPresentationStyle
          : DEFAULT_SETTINGS.interaction.visualPresentationStyle,
    },
  };
}

export function applyCharacterTuningDefaults(
  current: Settings,
  nextCharacterId: CharacterProfileId,
  options?: { preserveUserVoice?: boolean }
): Settings {
  const profile = getCharacterProfile(nextCharacterId);
  return {
    ...current,
    characterId: nextCharacterId,
    aiVoiceName:
      options?.preserveUserVoice === false
        ? profile.voice.voiceName
        : current.aiVoiceName,
    personality: { ...profile.defaultPreferences.personality },
    expressionAnimation: { ...profile.defaultPreferences.expressionAnimation },
  };
}

export function loadStoredSettings(): Settings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return normalizeSettings(JSON.parse(raw));
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveStoredSettings(settings: Settings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizeSettings(settings)));
  } catch {}
}

