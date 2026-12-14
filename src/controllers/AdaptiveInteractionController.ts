import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AttachmentPayload,
  CommunicationState,
  ExplainerActionType,
  ExplainerSubjectDomain,
  ExplanationDepth,
  InteractionEventType,
  Message,
  PresentationCard,
  PresentationPayload,
  PresentationViewType,
  RenderQualityMode,
  SavedSpatialSpace,
  SpatialAnchorKind,
  SpatialSceneCommand,
  SpatialSelectionInfo,
} from '../types';
import { IntentClassificationEngine } from '../engines/IntentClassificationEngine';
import { NewsPresentationEngine } from '../engines/NewsPresentationEngine';
import { ResearchPresentationEngine } from '../engines/ResearchPresentationEngine';
import { ExplanationStructureEngine } from '../engines/ExplanationStructureEngine';
import { useConversationContextManager } from './ConversationContextManager';
import { usePresentationModeController } from './PresentationModeController';
import { useSpatialCameraController } from './SpatialCameraController';
import { useRealWorldDataController } from './RealWorldDataController';
import { useFacePresentationController } from './FacePresentationController';
import { useVoicePresentationController } from './VoicePresentationController';
import { ResponseLatencyController } from './ResponseLatencyController';
import { StreamingResponseController } from './StreamingResponseController';
import { useResearchSequenceOrchestrator } from './ResearchSequenceOrchestrator';
import { AdaptivePresentationModeController } from './AdaptivePresentationModeController';
import { User } from 'firebase/auth';
import { usePresenterSynchronizationController } from './PresenterSynchronizationController';
import { useExplainerModeController } from './ExplainerModeController';
import { SpatialVoiceCommandController } from './SpatialVoiceCommandController';
import { SpatialPersistenceManager } from './SpatialPersistenceManager';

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
  beginSpeechStream: (
    onAllEnded?: () => void,
    onSentenceStart?: (index: number, sentence: string) => void
  ) => number;
  enqueueSpeechSentence: (sentence: string, genId: number) => void;
  finishSpeechStream: (genId: number) => void;
  stopSpeaking: (fromInterrupt?: boolean) => void;
  abortRecognition: () => void;
  startListening: () => void;
}

function enrichPresentation(
  raw: PresentationPayload,
  fallbackDepth: ExplanationDepth = 'standard'
): PresentationPayload {
  const normalizedNews = raw.news
    ? NewsPresentationEngine.normalizeArticles(raw.news)
    : undefined;
  const layoutType = ResearchPresentationEngine.resolveLayoutType({
    ...raw,
    news: normalizedNews,
  });
  const basePayload: PresentationPayload = {
    ...raw,
    layoutType,
    ...(normalizedNews && normalizedNews.length > 0 ? { news: normalizedNews } : {}),
  };
  return ExplanationStructureEngine.normalizeExplainerPayload(basePayload, fallbackDepth);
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
  beginSpeechStream,
  enqueueSpeechSentence,
  finishSpeechStream,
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
  const researchOrchestrator = useResearchSequenceOrchestrator();
  const modeRef = useRef(presentationCtrl.mode);
  modeRef.current = presentationCtrl.mode;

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

  const voicePresentation = useVoicePresentationController({
    isSpeaking,
    isPausedForReading: presentationCtrl.isPausedForReading,
    setIsPausedForReading: presentationCtrl.setIsPausedForReading,
    voiceOutputEnabled,
    autoListen,
    isVoiceActive,
    speakText,
    stopSpeaking,
    startListening,
  });

  const presenterSync = usePresenterSynchronizationController({
    activePresentation: presentationCtrl.activePresentation,
    isSpeaking,
    onFocusCard: presentationCtrl.selectCard,
    onFocusAnchor: researchOrchestrator.focusAnchor,
  });

  const submitPromptRef = useRef<
    (prompt: string, overrideDepth?: ExplanationDepth) => Promise<void>
  >(async () => {});

  const explainer = useExplainerModeController({
    activePresentation: presentationCtrl.activePresentation,
    isSpeaking,
    voiceOutputEnabled,
    isPausedForReading: presentationCtrl.isPausedForReading,
    setIsPausedForReading: presentationCtrl.setIsPausedForReading,
    beginSpeechStream,
    enqueueSpeechSentence,
    finishSpeechStream,
    stopSpeaking,
    onSentenceStartSync: presenterSync.syncWithSpokenSentence,
    submitPrompt: (prompt, overrideDepth) => submitPromptRef.current(prompt, overrideDepth),
  });

  const [isProcessing, setIsProcessing] = useState(false);
  const [isStreamSearching, setIsStreamSearching] = useState(false);
  const [liveCaption, setLiveCaption] = useState<{
    role: 'assistant' | 'error';
    text: string;
  } | null>(null);

  const [renderQuality, setRenderQuality] = useState<RenderQualityMode>('auto');
  const [selected3DObject, setSelected3DObject] =
    useState<SpatialSelectionInfo | null>(null);
  const [hovered3DObject, setHovered3DObject] =
    useState<SpatialSelectionInfo | null>(null);
  const [explainerDomain, setExplainerDomain] =
    useState<ExplainerSubjectDomain>('general');
  const [sceneCommand, setSceneCommand] = useState<SpatialSceneCommand | null>(
    null
  );
  const [simulationValues, setSimulationValues] = useState<Record<string, number>>(
    {}
  );
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [savedSpaces, setSavedSpaces] = useState<SavedSpatialSpace[]>([]);
  const [isSavingSpace, setIsSavingSpace] = useState(false);

  const selected3DObjectRef = useRef<SpatialSelectionInfo | null>(null);
  selected3DObjectRef.current = selected3DObject;
  const commandNonceRef = useRef(1);

  useEffect(() => {
    const unsub = SpatialPersistenceManager.subscribeAuth((user, ready) => {
      setCurrentUser(user);
      setAuthReady(ready);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!authReady) return;
    let active = true;
    SpatialPersistenceManager.listSpaces(currentUser)
      .then((spaces) => {
        if (active) setSavedSpaces(spaces);
      })
      .catch((err) => {
        console.warn('[SpatialPersistence] Failed to load saved spaces:', err);
      });
    return () => {
      active = false;
    };
  }, [authReady, currentUser]);

  const initSimulationValues = useCallback((pres: PresentationPayload) => {
    const next: Record<string, number> = {};
    pres.spatialScene?.simulationParameters?.forEach((p) => {
      next[p.id] = p.value;
    });
    setSimulationValues(next);
  }, []);

  const dispatchSceneCommand = useCallback(
    (cmd: Omit<SpatialSceneCommand, 'nonce'>) => {
      commandNonceRef.current += 1;
      setSceneCommand({
        ...cmd,
        nonce: commandNonceRef.current,
      });
      if (cmd.type === 'focus_relationship' || cmd.type === 'compare_objects') {
        researchOrchestrator.setPresentationStage('relationship_demo');
      } else if (cmd.type === 'show_whole_system') {
        researchOrchestrator.setPresentationStage('guided_explanation');
      }
    },
    [researchOrchestrator]
  );

  const setSimulationParam = useCallback(
    (paramId: string, value: number) => {
      if (!Number.isFinite(value)) return;
      setSimulationValues((prev) => ({ ...prev, [paramId]: value }));
      dispatchSceneCommand({
        type: 'set_simulation_param',
        simulationParamId: paramId,
        simulationParamValue: value,
      });
    },
    [dispatchSceneCommand]
  );

  const resetSimulationParams = useCallback(() => {
    const params =
      presentationCtrl.activePresentation?.spatialScene?.simulationParameters;
    if (!params?.length) return;
    const next: Record<string, number> = {};
    params.forEach((p) => {
      next[p.id] = p.value;
      dispatchSceneCommand({
        type: 'set_simulation_param',
        simulationParamId: p.id,
        simulationParamValue: p.value,
      });
    });
    setSimulationValues(next);
  }, [
    dispatchSceneCommand,
    presentationCtrl.activePresentation?.spatialScene?.simulationParameters,
  ]);

  const isProcessingRef = useRef(false);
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
    async (
      transcript: string,
      options?: {
        overrideDepth?: ExplanationDepth;
        overrideAttachment?: AttachmentPayload | null;
      }
    ) => {
      const cleanText = transcript.trim();
      const activeAttachment =
        options?.overrideAttachment !== undefined
          ? options.overrideAttachment
          : explainer.pendingAttachment;

      if ((!cleanText && !activeAttachment) || isProcessingRef.current) return;

      const effectiveInputText =
        cleanText ||
        (activeAttachment ? `Explain the attached file "${activeAttachment.name}".` : '');

      stopSpeaking(false);
      abortRecognition();
      clearError();

      const targetDepth = options?.overrideDepth || explainer.depthRef.current;

      // Instant 3D Spatial Voice/Text Command Interceptor (zoom, rotate, reset, ordinal bar/node focus, dual compare)
      const spatialCmd = !activeAttachment
        ? SpatialVoiceCommandController.resolve({
            input: effectiveInputText,
            activePresentation: presentationCtrl.activePresentation,
            selectedObject: selected3DObjectRef.current,
          })
        : null;

      if (spatialCmd) {
        if (spatialCmd.sceneCommand) {
          dispatchSceneCommand(spatialCmd.sceneCommand);
        }
        if (spatialCmd.switchToView) {
          presentationCtrl.selectView(spatialCmd.switchToView);
        }
        if (spatialCmd.selectCardId) {
          presentationCtrl.selectCard(spatialCmd.selectCardId);
          researchOrchestrator.focusAnchor(spatialCmd.selectCardId);
        }
        if (
          typeof spatialCmd.selectChartPointIndex === 'number' &&
          presentationCtrl.activePresentation?.chart?.data[
            spatialCmd.selectChartPointIndex
          ]
        ) {
          presentationCtrl.selectChartPoint(
            presentationCtrl.activePresentation.chart.data[
              spatialCmd.selectChartPointIndex
            ]
          );
        }

        if (spatialCmd.handledLocally) {
          const ackText = spatialCmd.spokenAck || 'Updated the 3D spatial view.';
          appendMessage({
            id: `${Date.now()}_u`,
            role: 'user',
            content: effectiveInputText,
            timestamp: Date.now(),
          });
          appendMessage({
            id: `${Date.now()}_a`,
            role: 'assistant',
            content: ackText,
            timestamp: Date.now(),
          });
          setLiveCaption({ role: 'assistant', text: ackText });
          sendEvent('AI_UNDERSTOOD');
          const ackGen = beginSpeechStream(() => {
            if (isVoiceActiveRef.current && autoListenRef.current) {
              startListening();
            }
          });
          enqueueSpeechSentence(ackText, ackGen);
          finishSpeechStream(ackGen);
          return;
        }
      }

      const aiEffectivePrompt = spatialCmd?.rewrittenPrompt || effectiveInputText;

      const intent = IntentClassificationEngine.classify({
        input: effectiveInputText,
        currentMode: presentationCtrl.mode,
        activePresentation: presentationCtrl.activePresentation,
        selectedCardId: presentationCtrl.selectedCardId,
        hasSelectedChartPoint: Boolean(presentationCtrl.selectedChartPoint),
        explainerModeEnabled: explainer.explainerModeRef.current,
        explanationDepth: targetDepth,
        hasAttachment: Boolean(activeAttachment),
        isPausedForReading: presentationCtrl.isPausedForReading,
      });

      if (intent.explainerAction === 'resume' && presentationCtrl.activePresentation) {
        explainer.resumeExplanation();
        return;
      }

      if (intent.requestedDepth && intent.requestedDepth !== explainer.depthRef.current) {
        explainer.setDepth(intent.requestedDepth);
      }

      const adaptivePlan = AdaptivePresentationModeController.resolve({
        currentMode: presentationCtrl.mode,
        researchPhase: researchOrchestrator.researchState.phase,
        intent,
      });

      if (adaptivePlan.shouldReturnToCloseUp) {
        presentationCtrl.closePresentation();
        researchOrchestrator.resetToIdle();
        explainer.setExplainerActive(false);
        explainer.resetContext();
        setSelected3DObject(null);
        setHovered3DObject(null);
        setExplainerDomain('general');
      } else if (
        (intent.commandType === 'switch_view' ||
          intent.commandType === 'show_sources') &&
        intent.requestedView
      ) {
        presentationCtrl.selectView(intent.requestedView);
      }

      const userMessage: Message = {
        id: `${Date.now()}_u`,
        role: 'user',
        content: effectiveInputText,
        timestamp: Date.now(),
      };
      const updatedMessages = appendMessage(userMessage);
      const modelMessages =
        aiEffectivePrompt !== effectiveInputText
          ? [
              ...updatedMessages.slice(0, -1),
              { ...userMessage, content: aiEffectivePrompt },
            ]
          : updatedMessages;

      // Clear pending attachment once attached to this turn
      if (activeAttachment && options?.overrideAttachment === undefined) {
        explainer.attachDocument(null);
      }

      // Instant client cache check for repeated research/news requests (skip when attachment or explicit depth override)
      if (
        intent.requiresRealWorldResearch &&
        intent.commandType !== 'dismiss_presentation' &&
        !activeAttachment &&
        !options?.overrideDepth
      ) {
        const cached = ResponseLatencyController.getCachedPresentation(effectiveInputText);
        if (cached) {
          const enriched = enrichPresentation(cached.presentation, targetDepth);
          initSimulationValues(enriched);
          presentationCtrl.openPresentation(enriched, intent.requestedView);
          researchOrchestrator.handlePresentationReady(enriched, enriched.focusCardId);
          explainer.recordSpokenResponse(cached.response);
          appendMessage({
            id: `${Date.now()}_a`,
            role: 'assistant',
            content: cached.response,
            timestamp: Date.now(),
          });
          setLiveCaption({ role: 'assistant', text: cached.response });
          sendEvent('AI_UNDERSTOOD');
          await voicePresentation.narrateResponse(cached.response, null, () => {
            researchOrchestrator.markSpeechFinished(true);
          });
          return;
        }
      }

      isProcessingRef.current = true;
      setIsProcessing(true);
      setIsStreamSearching(intent.requiresRealWorldResearch);
      presentationCtrl.setIsPausedForReading(false);
      researchOrchestrator.beginTurn(adaptivePlan.shouldRunResearchSequence);
      sendEvent('USER_SUBMITS_MESSAGE');

      const tier = ResponseLatencyController.resolveTier(intent);
      const timeoutMs = ResponseLatencyController.getTimeoutMs(tier);
      const abortController = new AbortController();
      activeAbortRef.current = abortController;
      const timeoutId = setTimeout(() => abortController.abort(), timeoutMs);

      const speechGenId = beginSpeechStream(
        () => {
          researchOrchestrator.markSpeechFinished(modeRef.current === 'intelligence');
          if (isVoiceActiveRef.current && autoListenRef.current) {
            startListening();
          }
        },
        (sentenceIdx) => {
          explainer.markSentenceStarted(sentenceIdx);
          presenterSync.syncWithSpokenSentence(sentenceIdx);
        }
      );

      let sentAnySentence = false;
      let openedPresentation = false;
      let acknowledgedStream = false;

      const finishTurnUi = () => {
        if (isProcessingRef.current) {
          isProcessingRef.current = false;
          setIsProcessing(false);
        }
        setIsStreamSearching(false);
      };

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
          explainerActive: Boolean(
            intent.isExplainerRequest ||
              explainer.explainerModeRef.current ||
              presentationCtrl.activePresentation?.layoutType === 'explainer'
          ),
          explanationDepth: targetDepth,
          activeSectionIndex: presenterSync.activeSentenceIndex,
        });

        let result;
        try {
          result = await StreamingResponseController.streamTurn(
            {
              sessionId: sessionIdRef.current,
              messages: modelMessages,
              intent,
              presentationContext: snapshot,
              attachment: activeAttachment,
              explainerMode: Boolean(
                intent.isExplainerRequest || explainer.explainerModeRef.current
              ),
              explanationDepth: targetDepth,
              signal: abortController.signal,
            },
            {
              onStatus: (phase, message) => {
                setIsStreamSearching(phase === 'searching');
                researchOrchestrator.handleStreamStatus(phase, message);
              },
              onSourcesPreview: (sources, groundingMode) => {
                researchOrchestrator.handleSourcesDiscovered(sources, groundingMode);
              },
              onTextDelta: (accumulated) => {
                if (!acknowledgedStream) {
                  acknowledgedStream = true;
                  sendEvent('AI_UNDERSTOOD');
                }
                setLiveCaption({ role: 'assistant', text: accumulated });
              },
              onSentenceReady: (sentence) => {
                sentAnySentence = true;
                if (!acknowledgedStream) {
                  acknowledgedStream = true;
                  sendEvent('AI_UNDERSTOOD');
                }
                finishTurnUi();
                enqueueSpeechSentence(sentence, speechGenId);
              },
              onPresentation: (presentation, targetView, focusCardId) => {
                openedPresentation = true;
                setIsStreamSearching(false);
                const enriched = enrichPresentation(presentation, targetDepth);
                initSimulationValues(enriched);
                presentationCtrl.openPresentation(
                  enriched,
                  targetView || intent.requestedView
                );
                if (focusCardId) {
                  presentationCtrl.selectCard(focusCardId);
                }
                researchOrchestrator.handlePresentationReady(enriched, focusCardId);
              },
              onPresentationPatch: (metadata) => {
                presentationCtrl.patchPresentationMetadata(metadata);
              },
            }
          );
        } catch (streamErr: any) {
          if (abortController.signal.aborted || sentAnySentence) {
            throw streamErr;
          }
          // Fallback to single-shot JSON endpoint only if SSE failed before streaming started
          const fallback = await sendAssistantTurn({
            sessionId: sessionIdRef.current,
            messages: modelMessages,
            voiceName: voiceNameRef.current || 'Kore',
            intent,
            presentationContext: snapshot,
            attachment: activeAttachment,
            explainerMode: Boolean(
              intent.isExplainerRequest || explainer.explainerModeRef.current
            ),
            explanationDepth: targetDepth,
            signal: abortController.signal,
          });
          result = {
            response: fallback.response,
            mode: fallback.mode,
            presentationAction: fallback.presentationAction || 'keep',
            presentation: fallback.presentation || null,
            focusCardId: fallback.focusCardId || null,
            targetView: fallback.targetView || null,
            modelUsed: fallback.modelUsed,
          };
        }

        clearTimeout(timeoutId);

        explainer.recordSpokenResponse(result.response);
        appendMessage({
          id: `${Date.now()}_a`,
          role: 'assistant',
          content: result.response,
          timestamp: Date.now(),
        });

        if (
          intent.commandType === 'dismiss_presentation' ||
          result.presentationAction === 'close' ||
          result.mode === 'companion'
        ) {
          if (presentationCtrl.mode !== 'companion') {
            presentationCtrl.closePresentation();
          }
          researchOrchestrator.resetToIdle();
          explainer.setExplainerActive(false);
        } else if (
          result.mode === 'intelligence' &&
          result.presentation &&
          !openedPresentation &&
          (result.presentationAction === 'open' ||
            result.presentationAction === 'update' ||
            !presentationCtrl.activePresentation)
        ) {
          const enriched = enrichPresentation(result.presentation, targetDepth);
          initSimulationValues(enriched);
          presentationCtrl.openPresentation(
            enriched,
            result.targetView || intent.requestedView
          );
          researchOrchestrator.handlePresentationReady(
            enriched,
            result.focusCardId || enriched.focusCardId
          );
          if (intent.requiresRealWorldResearch && !activeAttachment) {
            ResponseLatencyController.cachePresentation(
              effectiveInputText,
              enriched,
              result.response
            );
          }
        } else if (result.mode === 'intelligence' && result.presentation && openedPresentation) {
          if (intent.requiresRealWorldResearch && !activeAttachment) {
            ResponseLatencyController.cachePresentation(
              effectiveInputText,
              enrichPresentation(result.presentation, targetDepth),
              result.response
            );
          }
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
            researchOrchestrator.focusAnchor(result.focusCardId);
          }
        }

        setLiveCaption({ role: 'assistant', text: result.response });
        if (!acknowledgedStream) {
          sendEvent('AI_UNDERSTOOD');
        }
        finishTurnUi();

        if (!sentAnySentence && result.response.trim()) {
          enqueueSpeechSentence(result.response, speechGenId);
        }
        finishSpeechStream(speechGenId);
      } catch (err: any) {
        clearTimeout(timeoutId);
        finishTurnUi();
        finishSpeechStream(speechGenId);
        if (presentationCtrl.mode === 'companion') {
          researchOrchestrator.resetToIdle();
        }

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
      beginSpeechStream,
      buildPresentationContext,
      clearError,
      dispatchSceneCommand,
      enqueueSpeechSentence,
      explainer,
      finishSpeechStream,
      initSimulationValues,
      presentationCtrl,
      presenterSync,
      researchOrchestrator,
      sendAssistantTurn,
      sendEvent,
      sessionIdRef,
      startListening,
      stopSpeaking,
      voicePresentation,
    ]
  );

  submitPromptRef.current = async (prompt: string, overrideDepth?: ExplanationDepth) => {
    await submitUserInput(prompt, { overrideDepth });
  };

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
        explainer.pauseExplanation();
      }
    },
    [explainer, isSpeaking, presentationCtrl]
  );

  const selectCardSynced = useCallback(
    (cardId: string | null) => {
      presentationCtrl.selectCard(cardId);
      researchOrchestrator.focusAnchor(cardId);
      if (!cardId) {
        setSelected3DObject(null);
      }
    },
    [presentationCtrl, researchOrchestrator]
  );

  const handleSelect3DObject = useCallback(
    (info: SpatialSelectionInfo | null) => {
      setSelected3DObject(info);
      if (
        info?.kind === 'chart_bar' &&
        presentationCtrl.activePresentation?.chart?.data
      ) {
        const pt = presentationCtrl.activePresentation.chart.data.find(
          (d) => d.id === info.id
        );
        if (pt) {
          presentationCtrl.selectChartPoint(pt);
        }
      }
    },
    [presentationCtrl]
  );

  const handleSelectChartPointSynced = useCallback(
    (point: NonNullable<typeof presentationCtrl.selectedChartPoint>) => {
      presentationCtrl.selectChartPoint(point);
      dispatchSceneCommand({ type: 'focus_object', targetId: point.id });
    },
    [dispatchSceneCommand, presentationCtrl]
  );

  const askAboutSelected3DObject = useCallback(
    (info?: SpatialSelectionInfo | null) => {
      const target = info ?? selected3DObjectRef.current;
      if (!target) {
        void submitUserInput('Explain the key concept shown in this 3D scene.');
        return;
      }
      const topicSuffix = presentationCtrl.activePresentation?.topic
        ? ` in the context of ${presentationCtrl.activePresentation.topic}`
        : '';
      const metric = target.metricValue ? ` (${target.metricValue})` : '';
      void submitUserInput(
        `Explain "${target.label}"${metric}${topicSuffix}.`
      );
    },
    [presentationCtrl.activePresentation?.topic, submitUserInput]
  );

  const selectSpatialTarget = useCallback(
    (id: string, kind: SpatialAnchorKind) => {
      researchOrchestrator.focusAnchor(id);
      if (kind === 'chart') {
        presentationCtrl.selectView('statistics');
      } else if (kind === 'comparison') {
        presentationCtrl.selectView('comparison');
      } else if (kind === 'diagram') {
        if (presentationCtrl.activePresentation?.availableViews.includes('diagram')) {
          presentationCtrl.selectView('diagram');
        } else if (
          presentationCtrl.activePresentation?.availableViews.includes('explainer')
        ) {
          presentationCtrl.selectView('explainer');
        }
      } else if (kind === 'source' && id === 'sources_anchor') {
        presentationCtrl.selectView('sources');
      } else if (kind === 'news') {
        presentationCtrl.selectView('news');
        presentationCtrl.selectCard(id);
      } else {
        presentationCtrl.selectCard(id);
      }
    },
    [presentationCtrl, researchOrchestrator]
  );

  const closePresentationSynced = useCallback(() => {
    stopSpeaking(false);
    presentationCtrl.closePresentation();
    researchOrchestrator.resetToIdle();
    explainer.setExplainerActive(false);
    explainer.resetContext();
    setSelected3DObject(null);
    setHovered3DObject(null);
    setExplainerDomain('general');
    setSimulationValues({});
  }, [explainer, presentationCtrl, researchOrchestrator, stopSpeaking]);

  const restoreSavedSpace = useCallback(
    (space: SavedSpatialSpace) => {
      stopSpeaking(false);
      const enriched = enrichPresentation(
        {
          ...space.presentation,
          savedSpaceId: space.id,
        },
        explainer.depthRef.current
      );
      const nextSim: Record<string, number> = {};
      enriched.spatialScene?.simulationParameters?.forEach((p) => {
        const savedVal = space.simulationValues?.[p.id];
        nextSim[p.id] =
          typeof savedVal === 'number' && Number.isFinite(savedVal)
            ? savedVal
            : p.value;
      });
      setSimulationValues(nextSim);
      presentationCtrl.openPresentation(enriched, space.activeView);
      researchOrchestrator.handlePresentationReady(enriched, enriched.focusCardId);
      setLiveCaption({
        role: 'assistant',
        text: `Loaded saved workspace "${space.title}".`,
      });
      Object.entries(nextSim).forEach(([paramId, value]) => {
        dispatchSceneCommand({
          type: 'set_simulation_param',
          simulationParamId: paramId,
          simulationParamValue: value,
        });
      });
    },
    [
      dispatchSceneCommand,
      explainer.depthRef,
      presentationCtrl,
      researchOrchestrator,
      stopSpeaking,
    ]
  );

  const saveCurrentSpace = useCallback(async () => {
    const active = presentationCtrl.activePresentation;
    if (!active || isSavingSpace) return;
    setIsSavingSpace(true);
    try {
      const saved = await SpatialPersistenceManager.saveSpace({
        user: currentUser,
        presentation: active,
        activeView: presentationCtrl.activeView,
        simulationValues,
        messages: messagesRef.current,
        existingSpaces: savedSpaces,
      });
      presentationCtrl.setSavedSpaceId(saved.id);
      setSavedSpaces((prev) => [
        saved,
        ...prev.filter((s) => s.id !== saved.id),
      ]);
      setLiveCaption({
        role: 'assistant',
        text: `Saved "${saved.title}" to your spatial workspaces.`,
      });
    } catch (err: any) {
      setLiveCaption({
        role: 'error',
        text: err?.message || 'Could not save spatial workspace.',
      });
    } finally {
      setIsSavingSpace(false);
    }
  }, [
    currentUser,
    isSavingSpace,
    messagesRef,
    presentationCtrl,
    savedSpaces,
    simulationValues,
  ]);

  const deleteSavedSpace = useCallback(
    async (spaceId: string) => {
      try {
        await SpatialPersistenceManager.deleteSpace(currentUser, spaceId);
        setSavedSpaces((prev) => prev.filter((s) => s.id !== spaceId));
      } catch (err: any) {
        setLiveCaption({
          role: 'error',
          text: err?.message || 'Could not delete saved workspace.',
        });
      }
    },
    [currentUser]
  );

  const signInAccount = useCallback(async () => {
    try {
      await SpatialPersistenceManager.signIn();
    } catch (err: any) {
      setLiveCaption({
        role: 'error',
        text: err?.message || 'Google sign-in failed.',
      });
    }
  }, []);

  const signOutAccount = useCallback(async () => {
    try {
      await SpatialPersistenceManager.signOut();
    } catch (err: any) {
      setLiveCaption({
        role: 'error',
        text: err?.message || 'Sign-out failed.',
      });
    }
  }, []);

  const handleToggleExplainerDock = useCallback(() => {
    const next = !explainer.explainerModeEnabled;
    explainer.toggleExplainerMode();
    if (
      next &&
      presentationCtrl.activePresentation &&
      presentationCtrl.activePresentation.availableViews.includes('explainer')
    ) {
      presentationCtrl.selectView('explainer');
    }
  }, [explainer, presentationCtrl]);

  const handleExplainerCardAction = useCallback(
    (action: ExplainerActionType, card?: PresentationCard | null, stageTitle?: string) => {
      explainer.triggerExplainerAction(action, card, stageTitle);
    },
    [explainer]
  );

  return {
    messages,
    messagesRef,
    isProcessing,
    isFetchingResearch: isFetchingResearch || isStreamSearching,
    researchNotice,
    researchState: researchOrchestrator.researchState,
    liveCaption,
    spokenText: liveCaption?.role === 'assistant' ? liveCaption.text : '',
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
    explainerModeEnabled: explainer.explainerModeEnabled,
    explanationDepth: explainer.depth,
    pendingAttachment: explainer.pendingAttachment,
    activeSentenceIndex: presenterSync.activeSentenceIndex,
    activeProcessStepIndex: presenterSync.activeProcessStepIndex,
    canResumeExplanation:
      presentationCtrl.isPausedForReading && explainer.speechProgress.sentences.length > 0,
    renderQuality,
    setRenderQuality,
    selected3DObject,
    hovered3DObject,
    explainerDomain,
    sceneCommand,
    simulationValues,
    setSimulationParam,
    resetSimulationParams,
    restoreSavedSpace,
    currentUser,
    authReady,
    savedSpaces,
    isSavingSpace,
    saveCurrentSpace,
    deleteSavedSpace,
    signInAccount,
    signOutAccount,
    dispatchSceneCommand,
    select3DObject: handleSelect3DObject,
    hover3DObject: setHovered3DObject,
    setExplainerDomain,
    askAboutSelected3DObject,
    toggleExplainerMode: handleToggleExplainerDock,
    setExplanationDepth: explainer.changeDepth,
    attachDocument: explainer.attachDocument,
    onExplainerAction: handleExplainerCardAction,
    submitUserInput,
    closePresentation: closePresentationSynced,
    selectView: switchView,
    selectCard: selectCardSynced,
    selectSpatialTarget,
    toggleExpandCard: presentationCtrl.toggleExpandCard,
    selectChartPoint: handleSelectChartPointSynced,
    stepSection: presentationCtrl.stepSection,
    pauseReadingOrResume: explainer.togglePauseOrResume,
    askAboutSelection,
  };
}

