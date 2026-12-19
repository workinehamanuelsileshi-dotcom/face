import React, { useEffect, useState } from 'react';
import {
  Check,
  Compass,
  Heart,
  Mic,
  Play,
  RotateCcw,
  Sliders,
  Sparkles,
  UserCheck,
  Volume2,
  X,
} from 'lucide-react';
import {
  AIVoiceName,
  CharacterProfileId,
  CompanionEmotion,
  ExpressionAnimationPreferences,
  InteractionPreferences,
  PersonalityPreferences,
  Settings,
  Theme,
} from '../types';
import {
  DEFAULT_CHARACTER_PROFILE_ID,
  getAllCharacterProfiles,
  getCharacterProfile,
  VOICE_IDENTITY_CATALOG,
} from '../profiles/CharacterProfile';
import {
  applyCharacterTuningDefaults,
  DEFAULT_SETTINGS,
} from '../utils/storage';
import { CharacterPreviewViewport } from './CharacterPreviewViewport';

type SettingsSection =
  | 'character'
  | 'voice'
  | 'personality'
  | 'expressions'
  | 'interaction';

interface SettingsModalProps {
  isOpen: boolean;
  settings: Settings;
  theme: Theme;
  onUpdateSettings: (next: Settings) => void;
  onResetAllSettings: () => void;
  onTestVoice: (emotion: CompanionEmotion, phrase?: string) => void;
  onClose: () => void;
}

const SECTION_TABS: {
  id: SettingsSection;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'character', label: 'Character', Icon: UserCheck },
  { id: 'voice', label: 'Voice', Icon: Volume2 },
  { id: 'personality', label: 'Personality', Icon: Heart },
  { id: 'expressions', label: 'Expressions & Motion', Icon: Sparkles },
  { id: 'interaction', label: 'Interaction', Icon: Compass },
];

const SHOWCASE_EXPRESSIONS: { id: CompanionEmotion; label: string }[] = [
  { id: 'calm', label: 'Calm' },
  { id: 'happy', label: 'Happy' },
  { id: 'laughing', label: 'Laughing' },
  { id: 'sad', label: 'Sad' },
  { id: 'crying', label: 'Crying' },
  { id: 'surprised', label: 'Surprised' },
  { id: 'shocked', label: 'Shocked' },
  { id: 'thinking', label: 'Thinking' },
  { id: 'curious', label: 'Curious' },
  { id: 'angry', label: 'Angry' },
  { id: 'confused', label: 'Confused' },
  { id: 'sleepy', label: 'Sleepy' },
  { id: 'excited', label: 'Excited' },
  { id: 'embarrassed', label: 'Embarrassed' },
  { id: 'playful', label: 'Playful' },
];

const PERSONALITY_SLIDERS: {
  key: keyof PersonalityPreferences;
  label: string;
  lowLabel: string;
  highLabel: string;
}[] = [
  { key: 'humor', label: 'Humor', lowLabel: 'Serious', highLabel: 'Witty' },
  { key: 'playfulness', label: 'Playfulness', lowLabel: 'Straightforward', highLabel: 'Playful' },
  { key: 'energy', label: 'Energy', lowLabel: 'Calm', highLabel: 'Animated' },
  { key: 'warmth', label: 'Warmth', lowLabel: 'Measured', highLabel: 'Affectionate' },
  { key: 'expressiveness', label: 'Expressiveness', lowLabel: 'Subtle', highLabel: 'Vivid' },
  { key: 'formality', label: 'Formality', lowLabel: 'Casual', highLabel: 'Poised' },
];

const EXPRESSION_SLIDERS: {
  key: keyof ExpressionAnimationPreferences;
  label: string;
  min: number;
  max: number;
  lowLabel: string;
  highLabel: string;
}[] = [
  {
    key: 'facialIntensity',
    label: 'Facial Expression Intensity',
    min: 15,
    max: 100,
    lowLabel: 'Gentle',
    highLabel: 'Dramatic',
  },
  {
    key: 'animationIntensity',
    label: 'Body & Head Motion',
    min: 15,
    max: 100,
    lowLabel: 'Minimal',
    highLabel: 'Lively',
  },
  {
    key: 'reactionFrequency',
    label: 'Reaction Frequency',
    min: 10,
    max: 100,
    lowLabel: 'Steady',
    highLabel: 'Responsive',
  },
  {
    key: 'idleIntensity',
    label: 'Idle Life & Breathing',
    min: 0,
    max: 100,
    lowLabel: 'Still',
    highLabel: 'Organic',
  },
  {
    key: 'presenterGestureIntensity',
    label: 'Presenter Gestures',
    min: 10,
    max: 100,
    lowLabel: 'Restrained',
    highLabel: 'Dynamic',
  },
];

const VOICE_LIST = Object.values(VOICE_IDENTITY_CATALOG);

const CharacterEmblem: React.FC<{ active: boolean }> = ({ active }) => {
  const stroke = active ? '#2563EB' : 'currentColor';
  return (
    <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0" aria-hidden="true">
      <circle cx="18" cy="18" r="13.5" fill="#F7F8FA" stroke={stroke} strokeWidth="2" />
      <circle cx="13.5" cy="17.2" r="3.4" fill="#FAFBFD" stroke="#D5DAE3" strokeWidth="0.7" />
      <circle cx="13.5" cy="17.2" r="2.8" fill="#040507" />
      <rect x="11.7" y="15.3" width="1.15" height="1.7" rx="0.35" fill="#FFFFFF" opacity="0.92" />
      <rect x="14.2" y="15.4" width="0.85" height="1.45" rx="0.3" fill="#FFFFFF" opacity="0.58" />
      <circle cx="22.5" cy="17.2" r="3.4" fill="#FAFBFD" stroke="#D5DAE3" strokeWidth="0.7" />
      <circle cx="22.5" cy="17.2" r="2.8" fill="#040507" />
      <rect x="20.7" y="15.3" width="1.15" height="1.7" rx="0.35" fill="#FFFFFF" opacity="0.92" />
      <rect x="23.2" y="15.4" width="0.85" height="1.45" rx="0.3" fill="#FFFFFF" opacity="0.58" />
      <path d="M 15.2 22.3 Q 18 25.0 20.8 22.3" fill="none" stroke="#0D0F14" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
};

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  settings,
  theme,
  onUpdateSettings,
  onResetAllSettings,
  onTestVoice,
  onClose,
}) => {
  const [section, setSection] = useState<SettingsSection>('character');
  const [previewEmotion, setPreviewEmotion] = useState<CompanionEmotion>('happy');
  const [isSpeakingPreview, setIsSpeakingPreview] = useState(false);
  const [reactionNonce, setReactionNonce] = useState(0);
  const [testPhrase, setTestPhrase] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const profiles = getAllCharacterProfiles();
  const activeProfile = getCharacterProfile(settings.characterId);
  const dark = theme === 'dark';

  const applySuggestedCharacterTuning = (nextId: CharacterProfileId) => {
    onUpdateSettings(
      applyCharacterTuningDefaults(settings, nextId, { preserveUserVoice: true })
    );
  };

  const updatePersonality = (
    key: keyof PersonalityPreferences,
    value: number
  ) => {
    onUpdateSettings({
      ...settings,
      personality: {
        ...settings.personality,
        [key]: value,
      },
    });
  };

  const updateExpressionAnim = (
    key: keyof ExpressionAnimationPreferences,
    value: number
  ) => {
    onUpdateSettings({
      ...settings,
      expressionAnimation: {
        ...settings.expressionAnimation,
        [key]: value,
      },
    });
  };

  const updateInteraction = <K extends keyof InteractionPreferences>(
    key: K,
    value: InteractionPreferences[K]
  ) => {
    onUpdateSettings({
      ...settings,
      interaction: {
        ...settings.interaction,
        [key]: value,
      },
    });
  };

  const triggerReaction = () => {
    setPreviewEmotion((prev) => (prev === 'excited' ? 'happy' : 'excited'));
    setReactionNonce((n) => n + 1);
  };

  const cardSurface = dark
    ? 'bg-[#171A21] border-white/10'
    : 'bg-[#F8FAFC] border-black/10';
  const mutedText = dark ? 'text-white/60' : 'text-black/60';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/55"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full max-w-4xl max-h-[88vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden ${
          dark
            ? 'bg-[#111318] border-white/12 text-white'
            : 'bg-white border-black/10 text-[#111318]'
        }`}
      >
        {/* Header */}
        <header
          className={`flex items-center justify-between px-5 py-4 border-b ${
            dark ? 'border-white/10' : 'border-black/8'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Sliders className="w-5 h-5 text-blue-500" />
            <div>
              <h2 id="settings-modal-title" className="text-base font-semibold tracking-tight">
                Companion Personalization
              </h2>
              <p className={`text-xs ${mutedText}`}>
                Active character: {activeProfile.label} · Voice: {settings.aiVoiceName}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close personalization settings"
            className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
              dark ? 'hover:bg-white/10 text-white/75' : 'hover:bg-black/6 text-black/70'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Body */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          {/* Section Navigation */}
          <nav
            aria-label="Personalization sections"
            className={`shrink-0 border-b md:border-b-0 md:border-r md:w-56 p-2.5 flex md:flex-col gap-1 overflow-x-auto ${
              dark ? 'border-white/10 bg-[#0D0F14]' : 'border-black/8 bg-[#F9FAFB]'
            }`}
          >
            {SECTION_TABS.map(({ id, label, Icon }) => {
              const active = section === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSection(id)}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap transition-colors text-left ${
                    active
                      ? dark
                        ? 'bg-blue-500/20 text-blue-300'
                        : 'bg-blue-600/10 text-blue-700'
                      : dark
                      ? 'text-white/70 hover:bg-white/6 hover:text-white'
                      : 'text-black/70 hover:bg-black/5 hover:text-black'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          {/* Content Panel */}
          <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-6">
            {(section === 'character' || section === 'expressions') && (
              <div className={`rounded-2xl border p-4 space-y-3 ${cardSurface}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold">
                      Interactive 3D Preview — {activeProfile.label}
                    </h3>
                    <p className={`text-xs ${mutedText}`}>
                      Test facial expressions, reactions, and lip-sync in real time.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsSpeakingPreview((v) => !v)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        isSpeakingPreview
                          ? 'bg-blue-600 text-white border-blue-600'
                          : dark
                          ? 'border-white/15 hover:bg-white/10'
                          : 'border-black/15 hover:bg-black/5'
                      }`}
                    >
                      {isSpeakingPreview ? 'Stop Lip-Sync' : 'Test Lip-Sync'}
                    </button>
                    <button
                      type="button"
                      onClick={triggerReaction}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 transition-colors"
                    >
                      Trigger Reaction
                    </button>
                  </div>
                </div>

                <CharacterPreviewViewport
                  characterId={settings.characterId}
                  theme={theme}
                  emotion={previewEmotion}
                  expressionAnimation={settings.expressionAnimation}
                  interaction={settings.interaction}
                  isSpeakingPreview={isSpeakingPreview}
                  reactionNonce={reactionNonce}
                />

                <div>
                  <div className={`text-xs font-medium mb-2 ${mutedText}`}>
                    Expression Showcase ({previewEmotion})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {SHOWCASE_EXPRESSIONS.map((expr) => {
                      const active = previewEmotion === expr.id;
                      return (
                        <button
                          key={expr.id}
                          type="button"
                          onClick={() => setPreviewEmotion(expr.id)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                            active
                              ? 'bg-blue-600 text-white border-blue-600'
                              : dark
                              ? 'border-white/10 bg-white/4 text-white/80 hover:bg-white/10'
                              : 'border-black/10 bg-white text-black/75 hover:bg-black/5'
                          }`}
                        >
                          {expr.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* CHARACTER SECTION */}
            {section === 'character' && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-sm font-semibold">Companion Identity</h3>
                  <p className={`text-xs ${mutedText}`}>
                    Sculpted ceramic Face AI companion with synchronized gaze, expressive reactions, and 3D presentation posture.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3">
                  {profiles.map((profile) => {
                    const active = settings.characterId === profile.id;
                    return (
                      <div
                        key={profile.id}
                        className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                          active
                            ? dark
                              ? 'border-blue-500 bg-blue-500/10'
                              : 'border-blue-600 bg-blue-50/70'
                            : cardSurface
                        }`}
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <CharacterEmblem active={active} />
                            {active && (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-500">
                                <Check className="w-3.5 h-3.5" />
                                Active
                              </span>
                            )}
                          </div>
                          <div>
                            <div className="text-sm font-semibold">{profile.label}</div>
                            <p className={`text-xs mt-1 leading-relaxed ${mutedText}`}>
                              {profile.personality.tagline}
                            </p>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-black/8 dark:border-white/8 flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => applySuggestedCharacterTuning(profile.id)}
                            className={`text-[11px] font-medium px-2.5 py-1 rounded-md border transition-colors ${
                              dark
                                ? 'border-white/15 hover:bg-white/10 text-white/80'
                                : 'border-black/15 hover:bg-black/5 text-black/75'
                            }`}
                          >
                            Apply suggested tuning
                          </button>
                          {settings.aiVoiceName !== profile.voice.voiceName && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateSettings({
                                  ...settings,
                                  characterId: profile.id,
                                  aiVoiceName: profile.voice.voiceName,
                                })
                              }
                              className={`text-[11px] font-medium px-2.5 py-1 rounded-md border transition-colors ${
                                dark
                                  ? 'border-white/15 hover:bg-white/10 text-white/80'
                                  : 'border-black/15 hover:bg-black/5 text-black/75'
                              }`}
                            >
                              Use {profile.voice.voiceName} voice
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* VOICE SECTION */}
            {section === 'voice' && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold">Voice Identity & Delivery</h3>
                    <p className={`text-xs ${mutedText}`}>
                      Your chosen voice stays locked across Companion, Explainer, and character switches.
                    </p>
                  </div>
                  {settings.aiVoiceName !== activeProfile.voice.voiceName && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          ...settings,
                          aiVoiceName: activeProfile.voice.voiceName,
                        })
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        dark
                          ? 'border-white/15 hover:bg-white/10'
                          : 'border-black/15 hover:bg-black/5'
                      }`}
                    >
                      Use suggested ({activeProfile.voice.voiceName})
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {VOICE_LIST.map((v) => {
                    const selected = settings.aiVoiceName === v.voiceName;
                    return (
                      <button
                        key={v.voiceName}
                        type="button"
                        onClick={() =>
                          onUpdateSettings({
                            ...settings,
                            aiVoiceName: v.voiceName as AIVoiceName,
                          })
                        }
                        className={`flex items-center justify-between px-3.5 py-3 rounded-xl border text-left transition-colors ${
                          selected
                            ? dark
                              ? 'border-blue-500 bg-blue-500/12'
                              : 'border-blue-600 bg-blue-50/75'
                            : cardSurface
                        }`}
                      >
                        <div>
                          <div className="text-sm font-semibold">{v.displayName}</div>
                          <div className={`text-xs capitalize ${mutedText}`}>
                            {v.gender} voice profile
                          </div>
                        </div>
                        {selected && <Check className="w-4 h-4 text-blue-500 shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                <div className={`rounded-xl border p-4 space-y-4 ${cardSurface}`}>
                  <SliderRow
                    label="Speaking Speed"
                    value={Number(settings.voiceSpeed.toFixed(2))}
                    displayValue={`${settings.voiceSpeed.toFixed(2)}x`}
                    min={0.75}
                    max={1.35}
                    step={0.05}
                    lowLabel="Slower"
                    highLabel="Faster"
                    dark={dark}
                    onChange={(val) =>
                      onUpdateSettings({ ...settings, voiceSpeed: val })
                    }
                  />
                  <SliderRow
                    label="Voice Expressiveness"
                    value={Math.round(settings.voiceExpressiveness)}
                    displayValue={`${Math.round(settings.voiceExpressiveness)}%`}
                    min={0}
                    max={100}
                    step={1}
                    lowLabel="Neutral"
                    highLabel="Expressive"
                    dark={dark}
                    onChange={(val) =>
                      onUpdateSettings({ ...settings, voiceExpressiveness: val })
                    }
                  />
                  <SliderRow
                    label="Volume"
                    value={Math.round(settings.voiceVolume * 100)}
                    displayValue={`${Math.round(settings.voiceVolume * 100)}%`}
                    min={0}
                    max={100}
                    step={1}
                    lowLabel="Muted"
                    highLabel="Full"
                    dark={dark}
                    onChange={(val) =>
                      onUpdateSettings({ ...settings, voiceVolume: val / 100 })
                    }
                  />
                </div>

                <div className={`rounded-xl border p-4 space-y-3 ${cardSurface}`}>
                  <ToggleRow
                    label="Voice Output"
                    description="Speak responses aloud using the locked character voice."
                    checked={settings.voiceOutputEnabled}
                    dark={dark}
                    onChange={(checked) =>
                      onUpdateSettings({ ...settings, voiceOutputEnabled: checked })
                    }
                  />
                  <div className="border-t border-black/8 dark:border-white/8 pt-3">
                    <ToggleRow
                      label="Auto-Listen After Reply"
                      description="Automatically reopen the microphone after the companion finishes speaking."
                      checked={settings.autoListen}
                      dark={dark}
                      onChange={(checked) =>
                        onUpdateSettings({ ...settings, autoListen: checked })
                      }
                    />
                  </div>
                </div>

                <div className={`rounded-xl border p-4 flex flex-col sm:flex-row gap-2.5 ${cardSurface}`}>
                  <div className="flex-1 flex items-center gap-2">
                    <Mic className={`w-4 h-4 shrink-0 ${mutedText}`} />
                    <input
                      type="text"
                      value={testPhrase}
                      onChange={(e) => setTestPhrase(e.target.value)}
                      placeholder={`Say something as ${activeProfile.label} with ${settings.aiVoiceName}...`}
                      className={`w-full bg-transparent text-sm focus:outline-none ${
                        dark ? 'placeholder:text-white/35' : 'placeholder:text-black/35'
                      }`}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => onTestVoice(previewEmotion, testPhrase.trim() || undefined)}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 transition-colors shrink-0"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Test Voice
                  </button>
                </div>
              </div>
            )}

            {/* PERSONALITY SECTION */}
            {section === 'personality' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold">Conversational Personality</h3>
                    <p className={`text-xs ${mutedText}`}>
                      Directly guides humor frequency, warmth, conversational tone, and emotional energy.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        personality: { ...activeProfile.defaultPreferences.personality },
                      })
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      dark
                        ? 'border-white/15 hover:bg-white/10'
                        : 'border-black/15 hover:bg-black/5'
                    }`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset to {activeProfile.label} defaults
                  </button>
                </div>

                <div className={`rounded-xl border p-4 space-y-4 ${cardSurface}`}>
                  {PERSONALITY_SLIDERS.map((item) => (
                    <SliderRow
                      key={item.key}
                      label={item.label}
                      value={Math.round(settings.personality[item.key])}
                      displayValue={`${Math.round(settings.personality[item.key])}%`}
                      min={0}
                      max={100}
                      step={1}
                      lowLabel={item.lowLabel}
                      highLabel={item.highLabel}
                      dark={dark}
                      onChange={(val) => updatePersonality(item.key, val)}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* EXPRESSIONS & MOTION SECTION */}
            {section === 'expressions' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold">Expression & Animation Tuning</h3>
                    <p className={`text-xs ${mutedText}`}>
                      Controls live facial scaling, idle motion, reaction triggers, and presenter gestures.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        expressionAnimation: {
                          ...activeProfile.defaultPreferences.expressionAnimation,
                        },
                      })
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      dark
                        ? 'border-white/15 hover:bg-white/10'
                        : 'border-black/15 hover:bg-black/5'
                    }`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Motion Defaults
                  </button>
                </div>

                <div className={`rounded-xl border p-4 space-y-4 ${cardSurface}`}>
                  {EXPRESSION_SLIDERS.map((item) => (
                    <SliderRow
                      key={item.key}
                      label={item.label}
                      value={Math.round(settings.expressionAnimation[item.key])}
                      displayValue={`${Math.round(settings.expressionAnimation[item.key])}%`}
                      min={item.min}
                      max={item.max}
                      step={1}
                      lowLabel={item.lowLabel}
                      highLabel={item.highLabel}
                      dark={dark}
                      onChange={(val) => updateExpressionAnim(item.key, val)}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* INTERACTION SECTION */}
            {section === 'interaction' && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-sm font-semibold">Interaction & Presentation Behavior</h3>
                  <p className={`text-xs ${mutedText}`}>
                    Configure starting mode, automatic Explainer transitions, and 3D stage framing.
                  </p>
                </div>

                <div className={`rounded-xl border p-4 space-y-3 ${cardSurface}`}>
                  <div className="text-xs font-semibold uppercase tracking-wider opacity-60">
                    Default Starting Mode
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {(
                      [
                        {
                          id: 'companion',
                          title: 'Close-Up Companion',
                          desc: 'Natural conversation & intimate eye contact.',
                        },
                        {
                          id: 'intelligence',
                          title: 'Spatial Presenter',
                          desc: 'Wide 3D scene ready for diagrams & research cards.',
                        },
                      ] as const
                    ).map((opt) => {
                      const active = settings.interaction.defaultMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateInteraction('defaultMode', opt.id)}
                          className={`p-3 rounded-xl border text-left transition-colors ${
                            active
                              ? dark
                                ? 'border-blue-500 bg-blue-500/12'
                                : 'border-blue-600 bg-blue-50/75'
                              : dark
                              ? 'border-white/10 hover:bg-white/5'
                              : 'border-black/10 hover:bg-black/4'
                          }`}
                        >
                          <div className="text-sm font-semibold">{opt.title}</div>
                          <div className={`text-xs mt-0.5 ${mutedText}`}>{opt.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className={`rounded-xl border p-4 space-y-3.5 ${cardSurface}`}>
                  <ToggleRow
                    label="Auto-Switch Companion & Spatial Mode"
                    description="Automatically zoom out into Spatial Presenter mode for research and explanations."
                    checked={settings.interaction.autoModeSwitch}
                    dark={dark}
                    onChange={(v) => updateInteraction('autoModeSwitch', v)}
                  />
                  <div className="border-t border-black/8 dark:border-white/8 pt-3.5">
                    <ToggleRow
                      label="Auto-Show Visual Explanations"
                      description="Launch interactive 3D visuals automatically when answering deep or complex questions."
                      checked={settings.interaction.autoVisualExplain}
                      dark={dark}
                      onChange={(v) => updateInteraction('autoVisualExplain', v)}
                    />
                  </div>
                  <div className="border-t border-black/8 dark:border-white/8 pt-3.5">
                    <ToggleRow
                      label="Presenter Gestures"
                      description="Animate pointing, posture shifts, ear perks, and spatial hand/body emphasis."
                      checked={settings.interaction.presenterGesturesEnabled}
                      dark={dark}
                      onChange={(v) => updateInteraction('presenterGesturesEnabled', v)}
                    />
                  </div>
                </div>

                <div className={`rounded-xl border p-4 space-y-3 ${cardSurface}`}>
                  <div className="text-xs font-semibold uppercase tracking-wider opacity-60">
                    Visual Presentation Style
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'compact', label: 'Compact' },
                        { id: 'balanced', label: 'Balanced' },
                        { id: 'cinematic', label: 'Cinematic' },
                      ] as const
                    ).map((styleOpt) => {
                      const active =
                        settings.interaction.visualPresentationStyle === styleOpt.id;
                      return (
                        <button
                          key={styleOpt.id}
                          type="button"
                          onClick={() =>
                            updateInteraction('visualPresentationStyle', styleOpt.id)
                          }
                          className={`py-2 px-3 rounded-lg border text-xs font-semibold transition-colors ${
                            active
                              ? 'bg-blue-600 text-white border-blue-600'
                              : dark
                              ? 'border-white/12 hover:bg-white/8'
                              : 'border-black/12 hover:bg-black/4'
                          }`}
                        >
                          {styleOpt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <footer
          className={`px-5 py-3.5 border-t flex flex-wrap items-center justify-between gap-3 ${
            dark ? 'border-white/10 bg-[#0D0F14]' : 'border-black/8 bg-[#F9FAFB]'
          }`}
        >
          <button
            type="button"
            onClick={onResetAllSettings}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              dark
                ? 'border-white/15 text-white/75 hover:bg-white/10'
                : 'border-black/15 text-black/75 hover:bg-black/5'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset All to Defaults ({DEFAULT_SETTINGS.characterId === 'face-ai-default' ? 'Original' : ''})
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 transition-colors"
          >
            Done
          </button>
        </footer>
      </div>
    </div>
  );
};

interface SliderRowProps {
  label: string;
  value: number;
  displayValue: string;
  min: number;
  max: number;
  step: number;
  lowLabel: string;
  highLabel: string;
  dark: boolean;
  onChange: (value: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  displayValue,
  min,
  max,
  step,
  lowLabel,
  highLabel,
  dark,
  onChange,
}) => (
  <div className="space-y-1.5">
    <div className="flex items-center justify-between text-xs">
      <span className="font-medium">{label}</span>
      <span className="font-semibold tabular-nums text-blue-500">{displayValue}</span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      aria-label={label}
      className="w-full accent-blue-600 cursor-pointer"
    />
    <div
      className={`flex items-center justify-between text-[11px] ${
        dark ? 'text-white/45' : 'text-black/45'
      }`}
    >
      <span>{lowLabel}</span>
      <span>{highLabel}</span>
    </div>
  </div>
);

interface ToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  dark: boolean;
  onChange: (checked: boolean) => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({
  label,
  description,
  checked,
  dark,
  onChange,
}) => (
  <div className="flex items-center justify-between gap-4">
    <div>
      <div className="text-sm font-medium">{label}</div>
      <div className={`text-xs ${dark ? 'text-white/55' : 'text-black/55'}`}>
        {description}
      </div>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
        checked ? 'bg-blue-600' : dark ? 'bg-white/20' : 'bg-black/20'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  </div>
);
