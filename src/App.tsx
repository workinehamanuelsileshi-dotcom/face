import React, { useState, useEffect, useRef, useCallback } from 'react';
import { SpatialPresentationStage } from './components/SpatialPresentationStage';
import { InteractionDock } from './components/InteractionDock';
import { SettingsModal } from './components/SettingsModal';
import { useFaceController } from './controllers/useFaceController';
import { useVoiceInteractionController } from './controllers/VoiceInteractionController';
import { useAdaptiveInteractionController } from './controllers/AdaptiveInteractionController';
import { SpatialPersistenceManager } from './controllers/SpatialPersistenceManager';
import { getCharacterProfile } from './profiles/CharacterProfile';
import {
  DEFAULT_SETTINGS,
  loadStoredSettings,
  saveStoredSettings,
} from './utils/storage';
import { CompanionEmotion, Settings, Theme } from './types';
import {
  AlertTriangle,
  FolderOpen,
  LogIn,
  LogOut,
  Moon,
  SlidersHorizontal,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';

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
    expressionBlend,
    setExpressionBlend,
    acknowledgmentNonce,
    statusLabel,
    errorMessage,
    sendEvent,
    triggerAcknowledgment,
    clearError,
  } = useFaceController();

  const [inputText, setInputText] = useState('');
  const [headerSpacesOpen, setHeaderSpacesOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const cloudSyncedUidRef = useRef<string | null>(null);
  const cloudSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
    beginSpeechStream,
    enqueueSpeechSentence,
    finishSpeechStream,
    stopSpeaking,
    abortRecognition,
  } = useVoiceInteractionController({
    settings: {
      voiceSpeed: settings.voiceSpeed,
      voiceVolume: settings.voiceVolume,
      voiceExpressiveness: settings.voiceExpressiveness,
      characterId: settings.characterId,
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
    characterId: settings.characterId,
    personality: settings.personality,
    expressionAnimation: settings.expressionAnimation,
    interaction: settings.interaction,
    faceState,
    isSpeaking,
    voiceName: settings.aiVoiceName,
    voiceOutputEnabled: settings.voiceOutputEnabled,
    autoListen: settings.autoListen,
    isVoiceActive,
    reducedMotion,
    onExpressionChange: setExpressionBlend,
    sendEvent,
    clearError,
    speakText,
    beginSpeechStream,
    enqueueSpeechSentence,
    finishSpeechStream,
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
    const user = adaptive.currentUser;
    if (
      user?.uid &&
      user.emailVerified &&
      cloudSyncedUidRef.current === user.uid
    ) {
      if (cloudSaveTimerRef.current) clearTimeout(cloudSaveTimerRef.current);
      cloudSaveTimerRef.current = setTimeout(() => {
        void SpatialPersistenceManager.saveUserPreferences(user, settings);
      }, 650);
    }
    return () => {
      if (cloudSaveTimerRef.current) clearTimeout(cloudSaveTimerRef.current);
    };
  }, [adaptive.currentUser, settings]);

  useEffect(() => {
    if (!adaptive.authReady) return;
    const user = adaptive.currentUser;
    if (!user?.uid) {
      cloudSyncedUidRef.current = null;
      return;
    }
    if (cloudSyncedUidRef.current === user.uid) return;
    let cancelled = false;
    SpatialPersistenceManager.loadUserPreferences(user).then((cloudPrefs) => {
      if (cancelled) return;
      cloudSyncedUidRef.current = user.uid;
      if (cloudPrefs) {
        setSettings(cloudPrefs);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [adaptive.authReady, adaptive.currentUser]);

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
    if (isSpeaking) {
      adaptive.interruptExplanationSpeech();
    }
    toggleMic();
  };

  const handleSendMessage = (e?: React.FormEvent) => {
    e?.preventDefault();
    if ((!inputText.trim() && !adaptive.pendingAttachment) || adaptive.isProcessing) {
      return;
    }
    const text = inputText;
    setInputText('');
    void adaptive.submitUserInput(text);
  };

  const handleFaceSingleTap = useCallback(() => {
    if (isSpeaking) {
      adaptive.interruptExplanationSpeech();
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
    adaptive,
    isRecordingAudio,
    isSpeaking,
    isVoiceActive,
    stopListening,
    triggerAcknowledgment,
  ]);

  const handleFaceInterruptSpeaking = useCallback(() => {
    if (isSpeaking) {
      adaptive.interruptExplanationSpeech();
    }
  }, [adaptive, isSpeaking]);

  const handleTestVoice = useCallback(
    (emotion: CompanionEmotion, phrase?: string) => {
      const activeProfile = getCharacterProfile(settingsRef.current.characterId);
      const samplePhrase =
        phrase ||
        `Hi there! I'm ${activeProfile.label} speaking with the ${settingsRef.current.aiVoiceName} voice. Everything is connected and ready.`;
      setExpressionBlend({ primary: emotion, intensity: 0.95 });
      if (!settingsRef.current.voiceOutputEnabled) {
        setSettings((prev) => ({ ...prev, voiceOutputEnabled: true }));
        setTimeout(() => {
          void speakText(samplePhrase, { emotion });
        }, 40);
      } else {
        void speakText(samplePhrase, { emotion });
      }
    },
    [setExpressionBlend, speakText]
  );

  const handleResetAllSettings = useCallback(() => {
    setSettings({
      ...DEFAULT_SETTINGS,
      personality: { ...DEFAULT_SETTINGS.personality },
      expressionAnimation: { ...DEFAULT_SETTINGS.expressionAnimation },
      interaction: { ...DEFAULT_SETTINGS.interaction },
    });
  }, []);

  const displayCaptionText =
    interimTranscript || adaptive.liveCaption?.text || errorMessage;
  const isCaptionError =
    !interimTranscript &&
    (adaptive.liveCaption?.role === 'error' || Boolean(errorMessage));

  return (
    <div className="h-dvh w-screen flex flex-col justify-between bg-[#F7F7F7] dark:bg-[#0D0D0F] text-[#111111] dark:text-zinc-100 overflow-hidden transition-colors duration-300">
      {/* Minimal Header */}
      <header className="relative z-20 w-full px-6 sm:px-8 pt-5 pb-2 flex items-center justify-between shrink-0">
        <span className="text-sm font-semibold tracking-tight text-[#111111] dark:text-zinc-100 whitespace-nowrap shrink-0">
          Face AI
        </span>

        <div className="relative flex items-center gap-2 shrink-0">
          {adaptive.mode === 'companion' && adaptive.savedSpaces.length > 0 && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setHeaderSpacesOpen((v) => !v)}
                aria-label="Open saved spatial spaces"
                className="h-9 px-3 rounded-xl bg-white dark:bg-[#161618] border border-[#EAEAEA] dark:border-zinc-800 text-xs font-medium text-[#111111] dark:text-zinc-200 hover:bg-[#EAEAEA]/50 dark:hover:bg-zinc-800 transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <FolderOpen className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#22D3EE]" />
                <span>Spaces</span>
                <span className="font-mono tabular-nums text-[11px] text-[#76767C] dark:text-zinc-400">
                  {adaptive.savedSpaces.length}
                </span>
              </button>

              {headerSpacesOpen && (
                <div className="absolute right-0 top-11 z-40 w-72 rounded-2xl bg-white dark:bg-[#0A1628] border border-[#EAEAEA] dark:border-[#1E3354] shadow-lg p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#111111] dark:text-slate-100">
                      Saved Spatial Spaces
                    </span>
                    <button
                      type="button"
                      onClick={() => setHeaderSpacesOpen(false)}
                      className="text-[11px] text-[#76767C] hover:text-[#111111] dark:hover:text-slate-100"
                    >
                      Close
                    </button>
                  </div>
                  <div className="space-y-1.5 max-h-60 overflow-y-auto">
                    {adaptive.savedSpaces.map((sp) => (
                      <div
                        key={sp.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#EAEAEA] dark:border-[#1E3354] px-2.5 py-2 hover:border-[#2563EB]/40"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            adaptive.restoreSavedSpace(sp);
                            setHeaderSpacesOpen(false);
                          }}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="text-xs font-medium text-[#111111] dark:text-slate-100 truncate">
                            {sp.title}
                          </div>
                          <div className="text-[11px] text-[#76767C] dark:text-slate-400 truncate">
                            {sp.topic}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => adaptive.deleteSavedSpace(sp.id)}
                          aria-label={`Delete ${sp.title}`}
                          className="p-1 text-[#76767C] hover:text-red-500 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {adaptive.authReady && (
            adaptive.currentUser ? (
              <button
                type="button"
                onClick={adaptive.signOutAccount}
                title={`Signed in as ${adaptive.currentUser.displayName || adaptive.currentUser.email || 'User'}. Click to sign out`}
                className="h-9 px-2.5 rounded-xl bg-white dark:bg-[#161618] border border-[#EAEAEA] dark:border-zinc-800 text-xs font-medium text-[#111111] dark:text-zinc-200 hover:bg-[#EAEAEA]/50 dark:hover:bg-zinc-800 transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5 text-[#76767C] dark:text-zinc-400" />
                <span className="hidden sm:inline max-w-[96px] truncate">
                  {adaptive.currentUser.displayName?.split(' ')[0] || 'Account'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={adaptive.signInAccount}
                title="Sign in with Google to sync saved spatial spaces"
                className="h-9 px-2.5 rounded-xl bg-white dark:bg-[#161618] border border-[#EAEAEA] dark:border-zinc-800 text-xs font-medium text-[#111111] dark:text-zinc-200 hover:bg-[#EAEAEA]/50 dark:hover:bg-zinc-800 transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sign in</span>
              </button>
            )
          )}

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

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Open character and personalization settings"
            title="Personalization & Character"
            className="h-9 w-9 rounded-xl bg-white dark:bg-[#161618] border border-[#EAEAEA] dark:border-zinc-800 text-[#111111] dark:text-zinc-200 hover:bg-[#EAEAEA]/50 dark:hover:bg-zinc-800 transition-colors flex items-center justify-center"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Adaptive Primary Stage: Seamless transition between Companion Mode and Spatial Intelligence / Explainer Stage */}
      <SpatialPresentationStage
        mode={adaptive.mode}
        theme={theme}
        characterId={settings.characterId}
        expressionAnimation={settings.expressionAnimation}
        interaction={settings.interaction}
        faceState={faceState}
        expressionBlend={expressionBlend}
        statusLabel={statusLabel}
        speechAmplitude={speechAmplitude}
        isSpeaking={isSpeaking}
        acknowledgmentNonce={acknowledgmentNonce}
        reducedMotion={reducedMotion}
        isFetchingResearch={adaptive.isFetchingResearch}
        researchState={adaptive.researchState}
        camera={adaptive.camera}
        presenterGazeBias={adaptive.presenterGazeBias}
        presenterPosture={adaptive.presenterPosture}
        activePresentation={adaptive.activePresentation}
        activeView={adaptive.activeView}
        selectedCardId={adaptive.selectedCardId}
        expandedCardId={adaptive.expandedCardId}
        selectedChartPoint={adaptive.selectedChartPoint}
        isPausedForReading={adaptive.isPausedForReading}
        canResumeExplanation={adaptive.canResumeExplanation}
        explanationDepth={adaptive.explanationDepth}
        activeSentenceIndex={adaptive.activeSentenceIndex}
        activeProcessStepIndex={adaptive.activeProcessStepIndex}
        spokenText={adaptive.spokenText}
        lastUserMessage={adaptive.lastUserMessage}
        renderQuality={adaptive.renderQuality}
        selected3DObject={adaptive.selected3DObject}
        hovered3DObject={adaptive.hovered3DObject}
        explainerDomain={adaptive.explainerDomain}
        sceneCommand={adaptive.sceneCommand}
        onFaceSingleTap={handleFaceSingleTap}
        onFaceInterruptSpeaking={handleFaceInterruptSpeaking}
        onSelectView={adaptive.selectView}
        onStepSection={adaptive.stepSection}
        onSelectCard={adaptive.selectCard}
        onSelectSpatialTarget={adaptive.selectSpatialTarget}
        onSelect3DObject={adaptive.select3DObject}
        onHover3DObject={adaptive.hover3DObject}
        onDomainResolved={adaptive.setExplainerDomain}
        onDispatchSceneCommand={adaptive.dispatchSceneCommand}
        onSetRenderQuality={adaptive.setRenderQuality}
        onAskAboutSelected3DObject={adaptive.askAboutSelected3DObject}
        onToggleExpandCard={adaptive.toggleExpandCard}
        onSelectChartPoint={adaptive.selectChartPoint}
        onAskAboutSelection={adaptive.askAboutSelection}
        onSetExplanationDepth={adaptive.setExplanationDepth}
        onExplainerAction={adaptive.onExplainerAction}
        onPauseOrResume={adaptive.pauseReadingOrResume}
        onClosePresentation={adaptive.closePresentation}
        simulationValues={adaptive.simulationValues}
        onSimulationParamChange={adaptive.setSimulationParam}
        onResetSimulationParams={adaptive.resetSimulationParams}
        isExploded={adaptive.isExploded}
        isolatedObjectId={adaptive.isolatedObjectId}
        hiddenObjectIds={adaptive.hiddenObjectIds}
        selectedGraphEntityId={adaptive.selectedGraphEntityId}
        onSelectGraphEntity={adaptive.setSelectedGraphEntityId}
        savedSpaces={adaptive.savedSpaces}
        isSavingSpace={adaptive.isSavingSpace}
        onSaveCurrentSpace={adaptive.saveCurrentSpace}
        onOpenSavedSpace={adaptive.restoreSavedSpace}
        onDeleteSavedSpace={adaptive.deleteSavedSpace}
      />

      {/* Essential Interaction Controls */}
      <footer className="w-full px-4 sm:px-6 pb-6 pt-2 shrink-0 relative z-20">
        <div
          className={`mx-auto space-y-3 transition-all duration-300 ${
            adaptive.mode === 'intelligence'
              ? 'max-w-[640px]'
              : 'max-w-[580px]'
          }`}
        >
          {displayCaptionText && (
            <div className="flex items-start justify-between gap-3 px-4 py-2.5 rounded-2xl bg-white dark:bg-[#161618] border border-[#EAEAEA] dark:border-zinc-800">
              <div className="flex flex-col gap-2 min-w-0 flex-1">
                <div className="flex items-start gap-2 min-w-0">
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
                {!interimTranscript &&
                  adaptive.clarificationState &&
                  adaptive.clarificationState.options.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {adaptive.clarificationState.options.map((option) => (
                        <button
                          key={option}
                          type="button"
                          onClick={() => adaptive.resolveClarificationOption(option)}
                          className="px-2.5 py-1 rounded-lg bg-[#F7F9FC] dark:bg-[#0F213B] border border-[#2563EB]/30 dark:border-[#22D3EE]/35 text-[11px] font-medium text-[#111111] dark:text-slate-100 hover:bg-[#EAEAEA] dark:hover:bg-[#173055] transition-colors whitespace-nowrap shrink-0"
                        >
                          {option}
                        </button>
                      ))}
                    </div>
                  )}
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
            explainerModeEnabled={adaptive.explainerModeEnabled}
            onToggleExplainerMode={adaptive.toggleExplainerMode}
            pendingAttachment={adaptive.pendingAttachment}
            onAttachDocument={adaptive.attachDocument}
          />
        </div>
      </footer>

      <SettingsModal
        isOpen={settingsOpen}
        settings={settings}
        theme={theme}
        onUpdateSettings={setSettings}
        onResetAllSettings={handleResetAllSettings}
        onTestVoice={handleTestVoice}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}
