import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CommunicationState,
  InteractionEventType,
  Message,
  PresentationViewType,
} from '../types';
import { IntentClassificationEngine } from '../engines/IntentClassificationEngine';
import { useConversationContextManager } from './ConversationContextManager';
import { usePresentationModeController } from './PresentationModeController';
import { useSpatialCameraController } from './SpatialCameraController';
import { useRealWorldDataController } from './RealWorldDataController';
import { useFacePresentationController } from './FacePresentationController';

interface UseAdaptiveInteractionOptions {
  faceState: CommunicationState;
  isSpeaking: boolean;
  voiceName: string;
  voiceOutputEnabled: boolean;
  autoListen: boolean;
  isVoiceActive: boolean;
  reducedMotion: boolean;
  sendEvent: (
    event: InteractionEventType,
    _emotion?: unknown,
    errorMessage?: string
  ) => void;
  clearError: () => void;
  speakText: (
    text: string,
    options?: { preloadedAudioBase64?: string | null; onEnded?: () => void }
  ) => Promise<void>;
  stopSpeaking: (fromInterrupt?: boolean) => void;
  abortRecognition: () => void;
  startListening: () => void;
}

export function useAdaptiveInteractionController({
  faceState,
  isSpeaking,
  voiceName,
  voiceOutputEnabled,
  autoListen,
  isVoiceActive,
  reducedMotion,
  sendEvent,
  clearError,
  speakText,
  stopSpeaking,
  abortRecognition,
  startListening,
}: UseAdaptiveInteractionOptions) {
  const {
    messages,
    messagesRef,
    sessionIdRef,
    appendMessage,
    buildPresentationContext,
  } = useConversationContextManager();

  const presentationCtrl = usePresentationModeController();
  const camera = useSpatialCameraController(presentationCtrl.mode, reducedMotion);
  const { isFetchingResearch, researchNotice, sendAssistantTurn } =
    useRealWorldDataController();
  const facePresentation = useFacePresentationController({
    mode: presentationCtrl.mode,
    faceState,
    activePresentation: presentationCtrl.activePresentation,
    activeView: presentationCtrl.activeView,
    selectedCardId: presentationCtrl.selectedCardId,
    isPausedForReading: presentationCtrl.isPausedForReading,
  });

  const [isProcessing, setIsProcessing] = useState(false);
  const [liveCaption, setLiveCaption] = useState<{
    role: 'assistant' | 'error';
    text: string;
  } | null>(null);

  const isProcessingRef = useRef(false);
  const voiceOutputEnabledRef = useRef(voiceOutputEnabled);
  voiceOutputEnabledRef.current = voiceOutputEnabled;
  const voiceNameRef = useRef(voiceName);
  voiceNameRef.current = voiceName;
  const autoListenRef = useRef(autoListen);
  autoListenRef.current = autoListen;
  const isVoiceActiveRef = useRef(isVoiceActive);
  isVoiceActiveRef.current = isVoiceActive;

  const activeAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      activeAbortRef.current?.abort();
    };
  }, []);

  const submitUserInput = useCallback(
    async (transcript: string) => {
      const cleanText = transcript.trim();
      if (!cleanText || isProcessingRef.current) return;

      stopSpeaking(false);
      abortRecognition();
      clearError();

      const intent = IntentClassificationEngine.classify({
        input: cleanText,
        currentMode: presentationCtrl.mode,
        activePresentation: presentationCtrl.activePresentation,
        selectedCardId: presentationCtrl.selectedCardId,
        hasSelectedChartPoint: Boolean(presentationCtrl.selectedChartPoint),
      });

      // Handle immediate smooth presentation dismissal or view switches alongside AI voice response
      if (intent.commandType === 'dismiss_presentation') {
        presentationCtrl.closePresentation();
      } else if (
        (intent.commandType === 'switch_view' ||
          intent.commandType === 'show_sources') &&
        intent.requestedView
      ) {
        presentationCtrl.selectView(intent.requestedView);
      }

      isProcessingRef.current = true;
      setIsProcessing(true);
      presentationCtrl.setIsPausedForReading(false);
      sendEvent('USER_SUBMITS_MESSAGE');

      const userMessage: Message = {
        id: `${Date.now()}_u`,
        role: 'user',
        content: cleanText,
        timestamp: Date.now(),
      };
      const updatedMessages = appendMessage(userMessage);

      const abortController = new AbortController();
      activeAbortRef.current = abortController;
      const timeoutId = setTimeout(() => abortController.abort(), 60000);

      try {
        const snapshot = buildPresentationContext({
          mode:
            intent.commandType === 'dismiss_presentation'
              ? 'companion'
              : presentationCtrl.mode,
          activeView: intent.requestedView || presentationCtrl.activeView,
          presentation:
            intent.commandType === 'dismiss_presentation'
              ? null
              : presentationCtrl.activePresentation,
          selectedCardId: presentationCtrl.selectedCardId,
          selectedChartPoint: presentationCtrl.selectedChartPoint,
        });

        const result = await sendAssistantTurn({
          sessionId: sessionIdRef.current,
          messages: updatedMessages,
          voiceName: voiceNameRef.current || 'Kore',
          intent,
          presentationContext: snapshot,
          signal: abortController.signal,
        });

        clearTimeout(timeoutId);

        appendMessage({
          id: `${Date.now()}_a`,
          role: 'assistant',
          content: result.response,
          timestamp: Date.now(),
        });

        // Reconcile presentation state from intelligent server decision + user command
        if (
          intent.commandType === 'dismiss_presentation' ||
          result.presentationAction === 'close' ||
          result.mode === 'companion'
        ) {
          if (presentationCtrl.mode !== 'companion') {
            presentationCtrl.closePresentation();
          }
        } else if (
          result.mode === 'intelligence' &&
          result.presentation &&
          (result.presentationAction === 'open' ||
            result.presentationAction === 'update' ||
            !presentationCtrl.activePresentation)
        ) {
          presentationCtrl.openPresentation(
            result.presentation,
            result.targetView || intent.requestedView
          );
        } else if (result.mode === 'intelligence') {
          if (
            result.targetView &&
            presentationCtrl.activePresentation?.availableViews.includes(
              result.targetView
            )
          ) {
            presentationCtrl.selectView(result.targetView);
          }
          if (result.focusCardId) {
            presentationCtrl.selectCard(result.focusCardId);
          }
        }

        setLiveCaption({ role: 'assistant', text: result.response });
        sendEvent('AI_UNDERSTOOD');

        isProcessingRef.current = false;
        setIsProcessing(false);

        if (voiceOutputEnabledRef.current) {
          await speakText(result.response, {
            preloadedAudioBase64: result.audioBase64,
            onEnded: () => {
              if (isVoiceActiveRef.current && autoListenRef.current) {
                startListening();
              }
            },
          });
        }
      } catch (err: any) {
        clearTimeout(timeoutId);
        isProcessingRef.current = false;
        setIsProcessing(false);

        const errorMsg =
          err?.name === 'AbortError'
            ? 'The request timed out. Please try again.'
            : err?.message || 'Unable to reach assistant right now.';

        sendEvent('REQUEST_FAILURE', undefined, errorMsg);
        setLiveCaption({ role: 'error', text: errorMsg });
      }
    },
    [
      abortRecognition,
      appendMessage,
      buildPresentationContext,
      clearError,
      presentationCtrl,
      sendAssistantTurn,
      sendEvent,
      sessionIdRef,
      speakText,
      startListening,
      stopSpeaking,
    ]
  );

  const pauseReadingOrResume = useCallback(() => {
    if (isSpeaking) {
      stopSpeaking(true);
      presentationCtrl.setIsPausedForReading(true);
    } else if (presentationCtrl.isPausedForReading) {
      presentationCtrl.setIsPausedForReading(false);
    }
  }, [isSpeaking, presentationCtrl, stopSpeaking]);

  const askAboutSelection = useCallback(
    (prompt: string) => {
      void submitUserInput(prompt);
    },
    [submitUserInput]
  );

  const switchView = useCallback(
    (view: PresentationViewType) => {
      presentationCtrl.selectView(view);
      if (isSpeaking) {
        stopSpeaking(false);
      }
    },
    [isSpeaking, presentationCtrl, stopSpeaking]
  );

  return {
    messages,
    messagesRef,
    isProcessing,
    isFetchingResearch,
    researchNotice,
    liveCaption,
    setLiveCaption,
    mode: presentationCtrl.mode,
    activePresentation: presentationCtrl.activePresentation,
    activeView: presentationCtrl.activeView,
    selectedCardId: presentationCtrl.selectedCardId,
    expandedCardId: presentationCtrl.expandedCardId,
    selectedChartPoint: presentationCtrl.selectedChartPoint,
    isPausedForReading: presentationCtrl.isPausedForReading,
    camera,
    presenterGazeBias: facePresentation.presenterGazeBias,
    presenterPosture: facePresentation.presenterPosture,
    submitUserInput,
    closePresentation: presentationCtrl.closePresentation,
    selectView: switchView,
    selectCard: presentationCtrl.selectCard,
    toggleExpandCard: presentationCtrl.toggleExpandCard,
    selectChartPoint: presentationCtrl.selectChartPoint,
    stepSection: presentationCtrl.stepSection,
    pauseReadingOrResume,
    askAboutSelection,
  };
}
