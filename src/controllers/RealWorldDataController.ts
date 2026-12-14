import { useCallback, useState } from 'react';
import {
  AttachmentPayload,
  CompanionEmotion,
  CompanionPersonalityContext,
  ExplanationDepth,
  ExpressionBlend,
  IntentClassificationResult,
  Message,
  PresentationContextSnapshot,
  PresentationPayload,
} from '../types';

export interface AssistantTurnResponse {
  response: string;
  mode: 'companion' | 'intelligence';
  presentationAction?: 'open' | 'update' | 'close' | 'focus_card' | 'switch_view' | 'keep';
  presentation?: PresentationPayload | null;
  focusCardId?: string | null;
  targetView?: PresentationPayload['activeView'] | null;
  companionCue?: ExpressionBlend;
  audioBase64?: string | null;
  modelUsed?: string;
}

export function useRealWorldDataController() {
  const [isFetchingResearch, setIsFetchingResearch] = useState(false);
  const [researchNotice, setResearchNotice] = useState<string | null>(null);

  const sendAssistantTurn = useCallback(
    async (params: {
      sessionId: string;
      messages: Message[];
      voiceName: string;
      intent: IntentClassificationResult;
      presentationContext: PresentationContextSnapshot;
      personalityContext?: CompanionPersonalityContext | null;
      attachment?: AttachmentPayload | null;
      explainerMode?: boolean;
      explanationDepth?: ExplanationDepth;
      signal?: AbortSignal;
    }): Promise<AssistantTurnResponse> => {
      const {
        sessionId,
        messages,
        voiceName,
        intent,
        presentationContext,
        personalityContext,
        attachment,
        explainerMode,
        explanationDepth,
        signal,
      } = params;

      if (intent.requiresRealWorldResearch) {
        setIsFetchingResearch(true);
      }
      setResearchNotice(null);

      try {
        const res = await fetch('/api/assistant/message', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal,
          body: JSON.stringify({
            sessionId,
            userId: 'default',
            messages,
            includeAudio: false,
            voiceName,
            intentHint: intent,
            presentationContext,
            personalityContext: personalityContext || null,
            attachment: attachment || null,
            explainerMode: Boolean(explainerMode),
            explanationDepth: explanationDepth || 'standard',
          }),
        });

        const contentType = res.headers.get('content-type');
        if (!contentType || !contentType.includes('application/json')) {
          throw new Error('Unexpected server response.');
        }

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Unable to process request.');
        }

        if (data.presentation?.dataStatus?.notice) {
          setResearchNotice(data.presentation.dataStatus.notice);
        }

        const primaryEmotion =
          data.emotion && data.emotion !== 'idle'
            ? (data.emotion as CompanionEmotion)
            : 'happy';

        return {
          response: data.response,
          mode: data.mode === 'intelligence' ? 'intelligence' : 'companion',
          presentationAction: data.presentationAction || 'keep',
          presentation: data.presentation || null,
          focusCardId: data.focusCardId || null,
          targetView: data.targetView || null,
          companionCue: {
            primary: primaryEmotion,
            secondary: data.secondaryEmotion || null,
            deliveryTone: data.deliveryTone || 'warm',
            intensity: 0.92,
          },
          audioBase64: data.audioBase64 || null,
          modelUsed: data.modelUsed,
        };
      } finally {
        setIsFetchingResearch(false);
      }
    },
    []
  );

  return {
    isFetchingResearch,
    researchNotice,
    sendAssistantTurn,
  };
}
