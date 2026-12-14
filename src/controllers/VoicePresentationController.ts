import { useCallback, useEffect, useRef } from 'react';
import { PresentationPayload } from '../types';

interface UseVoicePresentationOptions {
  isSpeaking: boolean;
  isPausedForReading: boolean;
  setIsPausedForReading: (paused: boolean) => void;
  voiceOutputEnabled: boolean;
  autoListen: boolean;
  isVoiceActive: boolean;
  speakText: (
    text: string,
    options?: { preloadedAudioBase64?: string | null; onEnded?: () => void }
  ) => Promise<void>;
  stopSpeaking: (fromInterrupt?: boolean) => void;
  startListening: () => void;
}

/**
 * Coordinates AI voice narration during Spatial News & Research Presentations,
 * handling pause-for-reading, instant user interruption, and voice handoff.
 */
export function useVoicePresentationController({
  isSpeaking,
  isPausedForReading,
  setIsPausedForReading,
  voiceOutputEnabled,
  autoListen,
  isVoiceActive,
  speakText,
  stopSpeaking,
  startListening,
}: UseVoicePresentationOptions) {
  const voiceOutputEnabledRef = useRef(voiceOutputEnabled);
  voiceOutputEnabledRef.current = voiceOutputEnabled;
  const autoListenRef = useRef(autoListen);
  autoListenRef.current = autoListen;
  const isVoiceActiveRef = useRef(isVoiceActive);
  isVoiceActiveRef.current = isVoiceActive;

  useEffect(() => {
    voiceOutputEnabledRef.current = voiceOutputEnabled;
  }, [voiceOutputEnabled]);

  const narrateResponse = useCallback(
    async (
      text: string,
      preloadedAudioBase64?: string | null,
      onEndedCallback?: () => void
    ) => {
      if (!voiceOutputEnabledRef.current || !text.trim()) {
        onEndedCallback?.();
        return;
      }
      await speakText(text, {
        preloadedAudioBase64,
        onEnded: () => {
          onEndedCallback?.();
          if (isVoiceActiveRef.current && autoListenRef.current) {
            startListening();
          }
        },
      });
    },
    [speakText, startListening]
  );

  const narrateSummaryBrief = useCallback(
    async (presentation: PresentationPayload) => {
      if (!voiceOutputEnabledRef.current || !presentation.summary) return;
      setIsPausedForReading(false);
      await speakText(presentation.summary);
    },
    [setIsPausedForReading, speakText]
  );

  const togglePauseForReading = useCallback(() => {
    if (isSpeaking) {
      stopSpeaking(true);
      setIsPausedForReading(true);
    } else if (isPausedForReading) {
      setIsPausedForReading(false);
    }
  }, [isPausedForReading, isSpeaking, setIsPausedForReading, stopSpeaking]);

  return {
    narrateResponse,
    narrateSummaryBrief,
    togglePauseForReading,
  };
}
