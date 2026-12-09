import { Settings } from '../types';

export const DEFAULT_SETTINGS: Settings = {
  voiceSpeed: 1.0,
  voiceVolume: 0.9,
  autoListen: false,
  aiVoiceName: 'Kore',
  voiceOutputEnabled: true,
};

const STORAGE_KEY = 'face_ai_minimal_settings_v1';

export function loadStoredSettings(): Settings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveStoredSettings(settings: Settings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {}
}
