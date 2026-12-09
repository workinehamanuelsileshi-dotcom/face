import React, { useState, useEffect, useRef, useCallback } from 'react';
import { SpatialPresentationStage } from './components/SpatialPresentationStage';
import { InteractionDock } from './components/InteractionDock';
import { useFaceController } from './controllers/useFaceController';
import { useVoiceInteractionController } from './controllers/VoiceInteractionController';
import { useAdaptiveInteractionController } from './controllers/AdaptiveInteractionController';
import { loadStoredSettings, saveStoredSettings } from './utils/storage';
import { Settings, Theme } from './types';
import { AlertTriangle, Moon, Sun, Volume2, VolumeX, X } from 'lucide-react';

export default function App() {
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem('face_ai_theme');
    if (saved === 'dark' || saved === 'light') return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  });

  const [reducedMotion, setReducedMotion] = useState(false);
  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mediaQuery.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mediaQuery.addEventListener('change', handler);
    return () => mediaQuery.removeEventListener('change', handler);
  }, []);

  const [settings, setSettings] = useState<Settings>(() => loadStoredSettings());
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const {
    faceState,
    acknowledgmentNonce,
    statusLabel,
    errorMessage,
    sendEvent,
    triggerAcknowledgment,
    clearError,
  } = useFaceController();

  const [inputText, setInputText] = useState('');

  const submitUserInputRef = useRef<(transcript: string) => Promise<void>>(
    async () => {}
  );
  const setVoiceErrorCaptionRef = useRef<(msg: string) => void>(() => {});

  const handleVoiceTranscriptReady = useCallback((transcript: string) => {
    void submitUserInputRef.current(transcript);
  }, []);

  const handleVoiceUserFinishedSpeaking = useCallback(() => {
    sendEvent('AI_UNDERSTOOD');
  }, [sendEvent]);

  const handleVoiceError = useCallback((message: string) => {
    setVoiceErrorCaptionRef.current(message);
  }, []);

  const {
    isVoiceActive,
    isRecordingAudio,
    isSpeaking,
    interimTranscript,
    speechAmplitude,
    startListening,
    stopListening,
    toggleMic,
    speakText,
    stopSpeaking,
    abortRecognition,
  } = useVoiceInteractionController({
    settings: {
      voiceSpeed: settings.voiceSpeed,
      voiceVolume: settings.voiceVolume,
      autoListen: settings.autoListen,
      aiVoiceName: settings.aiVoiceName,
      voiceOutputEnabled: settings.voiceOutputEnabled,
    },
    onTranscriptReady: handleVoiceTranscriptReady,
    onUserFinishedSpeaking: handleVoiceUserFinishedSpeaking,
    onStateEvent: sendEvent,
    onVoiceError: handleVoiceError,
  });

  const adaptive = useAdaptiveInteractionController({
    faceState,
    isSpeaking,
    voiceName: settings.aiVoiceName,
    voiceOutputEnabled: settings.voiceOutputEnabled,
    autoListen: settings.autoListen,
    isVoiceActive,
    reducedMotion,
    sendEvent,
    clearError,
    speakText,
    stopSpeaking,
    abortRecognition,
    startListening,
  });

  submitUserInputRef.current = adaptive.submitUserInput;
  setVoiceErrorCaptionRef.current = useCallback(
    (msg: string) => adaptive.setLiveCaption({ role: 'error', text: msg }),
    [adaptive]
  );

  useEffect(() => {
    saveStoredSettings(settings);
  }, [settings]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('face_ai_theme', theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const handleToggleMic = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    toggleMic();
  };

  const handleSendMessage = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!inputText.trim() || adaptive.isProcessing) return;
    const text = inputText;
    setInputText('');
    void adaptive.submitUserInput(text);
  };

  const handleFaceSingleTap = useCallback(() => {
    if (isSpeaking) {
      stopSpeaking(true);
      return;
    }
    if (isVoiceActive || isRecordingAudio) {
      stopListening();
      return;
    }
    if (!adaptive.isProcessing) {
      triggerAcknowledgment();
    }
  }, [
    adaptive.isProcessing,
    isRecordingAudio,
    isSpeaking,
    isVoiceActive,
    stopListening,
    stopSpeaking,
    triggerAcknowledgment,
  ]);

  const handleFaceInterruptSpeaking = useCallback(() => {
    if (isSpeaking) {
      stopSpeaking(true);
    }
  }, [isSpeaking, stopSpeaking]);

  const displayCaptionText =
    interimTranscript || adaptive.liveCaption?.text || errorMessage;
  const isCaptionError =
    !interimTranscript &&
    (adaptive.liveCaption?.role === 'error' || Boolean(errorMessage));

  return (
    <div className="min-h-dvh w-screen flex flex-col justify-between bg-[#F7F7F7] dark:bg-[#0D0D0F] text-[#111111] dark:text-zinc-100 overflow-x-hidden transition-colors duration-300">
      {/* Minimal Header */}
      <header className="w-full px-6 sm:px-8 pt-5 pb-2 flex items-center justify-between shrink-0">
        <span className="text-sm font-semibold tracking-tight text-[#111111] dark:text-zinc-100 whitespace-nowrap shrink-0">
          Face AI
        </span>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              const nextEnabled = !settings.voiceOutputEnabled;
              if (!nextEnabled) stopSpeaking(false);
              setSettings((prev) => ({
                ...prev,
                voiceOutputEnabled: nextEnabled,
              }));
            }}
            aria-label={
              settings.voiceOutputEnabled
                ? 'Mute voice output'
                : 'Enable voice output'
            }
            title={settings.voiceOutputEnabled ? 'Voice on' : 'Voice muted'}
            className="h-9 w-9 rounded-xl bg-white dark:bg-[#161618] border border-[#EAEAEA] dark:border-zinc-800 text-[#111111] dark:text-zinc-200 hover:bg-[#EAEAEA]/50 dark:hover:bg-zinc-800 transition-colors flex items-center justify-center"
          >
            {settings.voiceOutputEnabled ? (
              <Volume2 className="w-4 h-4" />
            ) : (
              <VolumeX className="w-4 h-4 text-[#A6A6A6]" />
            )}
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            title="Toggle theme"
            className="h-9 w-9 rounded-xl bg-white dark:bg-[#161618] border border-[#EAEAEA] dark:border-zinc-800 text-[#111111] dark:text-zinc-200 hover:bg-[#EAEAEA]/50 dark:hover:bg-zinc-800 transition-colors flex items-center justify-center"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>
        </div>
      </header>

      {/* Adaptive Primary Stage: Seamless transition between Companion Mode and Spatial Intelligence Presentation */}
      <SpatialPresentationStage
        mode={adaptive.mode}
        theme={theme}
        faceState={faceState}
        statusLabel={statusLabel}
        speechAmplitude={speechAmplitude}
        isSpeaking={isSpeaking}
        acknowledgmentNonce={acknowledgmentNonce}
        reducedMotion={reducedMotion}
        isFetchingResearch={adaptive.isFetchingResearch}
        camera={adaptive.camera}
        presenterGazeBias={adaptive.presenterGazeBias}
        presenterPosture={adaptive.presenterPosture}
        activePresentation={adaptive.activePresentation}
        activeView={adaptive.activeView}
        selectedCardId={adaptive.selectedCardId}
        expandedCardId={adaptive.expandedCardId}
        selectedChartPoint={adaptive.selectedChartPoint}
        isPausedForReading={adaptive.isPausedForReading}
        onFaceSingleTap={handleFaceSingleTap}
        onFaceInterruptSpeaking={handleFaceInterruptSpeaking}
        onSelectView={adaptive.selectView}
        onStepSection={adaptive.stepSection}
        onSelectCard={adaptive.selectCard}
        onToggleExpandCard={adaptive.toggleExpandCard}
        onSelectChartPoint={adaptive.selectChartPoint}
        onAskAboutSelection={adaptive.askAboutSelection}
        onPauseOrResume={adaptive.pauseReadingOrResume}
        onClosePresentation={adaptive.closePresentation}
      />

      {/* Essential Interaction Controls */}
      <footer className="w-full px-4 sm:px-6 pb-6 pt-2 shrink-0 relative z-20">
        <div
          className={`mx-auto space-y-3 transition-all duration-300 ${
            adaptive.mode === 'intelligence'
              ? 'max-w-[640px]'
              : 'max-w-[500px]'
          }`}
        >
          {displayCaptionText && (
            <div className="flex items-start justify-between gap-3 px-4 py-2.5 rounded-2xl bg-white dark:bg-[#161618] border border-[#EAEAEA] dark:border-zinc-800">
              <div className="flex items-start gap-2 min-w-0 flex-1">
                {isCaptionError && (
                  <AlertTriangle className="w-3.5 h-3.5 text-[#111111] dark:text-zinc-200 shrink-0 mt-0.5" />
                )}
                <p
                  className={`text-xs leading-relaxed select-text ${
                    interimTranscript
                      ? 'text-[#647F9B] dark:text-[#7894B2]'
                      : isCaptionError
                      ? 'text-[#111111] dark:text-zinc-200'
                      : 'text-[#4A4A4F] dark:text-zinc-300'
                  }`}
                >
                  {displayCaptionText}
                </p>
              </div>
              {!interimTranscript && (
                <button
                  type="button"
                  onClick={() => {
                    adaptive.setLiveCaption(null);
                    clearError();
                  }}
                  aria-label="Dismiss caption"
                  className="p-1 text-[#A6A6A6] hover:text-[#111111] dark:hover:text-zinc-200 transition-colors shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          <InteractionDock
            inputText={inputText}
            onInputChange={setInputText}
            onSubmit={handleSendMessage}
            isProcessing={adaptive.isProcessing}
            isVoiceActive={isVoiceActive}
            isRecordingAudio={isRecordingAudio}
            onToggleMic={handleToggleMic}
          />
        </div>
      </footer>
    </div>
  );
}
