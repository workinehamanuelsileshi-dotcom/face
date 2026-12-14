import {
  AttachmentPayload,
  CompanionPersonalityContext,
  ExplanationDepth,
  ExpressionBlend,
  IntentClassificationResult,
  Message,
  PresentationContextSnapshot,
  PresentationPayload,
  PresentationSource,
  PresentationViewType,
} from '../types';

export interface StreamTurnCallbacks {
  onAck?: (tier: string) => void;
  onStatus?: (phase: string, message: string) => void;
  onSourcesPreview?: (
    sources: PresentationSource[],
    groundingMode: string
  ) => void;
  onCompanionCue?: (cue: ExpressionBlend) => void;
  onTextDelta?: (accumulated: string, delta: string) => void;
  onSentenceReady?: (
    sentence: string,
    index: number,
    companionCue?: ExpressionBlend
  ) => void;
  onPresentation?: (
    presentation: PresentationPayload,
    targetView?: PresentationViewType | null,
    focusCardId?: string | null
  ) => void;
  onPresentationPatch?: (
    metadata: Array<{
      url: string;
      imageUrl?: string;
      publisher?: string;
      publishedDate?: string;
    }>
  ) => void;
}

export interface StreamTurnResult {
  response: string;
  mode: 'companion' | 'intelligence';
  presentationAction: 'open' | 'update' | 'close' | 'focus_card' | 'switch_view' | 'keep';
  presentation: PresentationPayload | null;
  focusCardId: string | null;
  targetView: PresentationViewType | null;
  companionCue?: ExpressionBlend;
  modelUsed?: string;
  latencyMs?: number;
}

/**
 * Streams AI tokens, expressive companion cues, sentence-level audio triggers,
 * and progressive spatial presentations over Server-Sent Events (/api/assistant/stream).
 */
export class StreamingResponseController {
  static async streamTurn(
    params: {
      sessionId: string;
      messages: Message[];
      intent: IntentClassificationResult;
      presentationContext: PresentationContextSnapshot;
      personalityContext?: CompanionPersonalityContext | null;
      attachment?: AttachmentPayload | null;
      explainerMode?: boolean;
      explanationDepth?: ExplanationDepth;
      signal: AbortSignal;
    },
    callbacks: StreamTurnCallbacks
  ): Promise<StreamTurnResult> {
    const resp = await fetch('/api/assistant/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: params.signal,
      body: JSON.stringify({
        sessionId: params.sessionId,
        userId: 'default',
        messages: params.messages,
        intentHint: params.intent,
        presentationContext: params.presentationContext,
        personalityContext: params.personalityContext || null,
        attachment: params.attachment || null,
        explainerMode: Boolean(params.explainerMode),
        explanationDepth: params.explanationDepth || 'standard',
      }),
    });

    if (!resp.ok || !resp.body) {
      throw new Error(`Stream unavailable (${resp.status})`);
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let accumulatedText = '';
    let finalDone: StreamTurnResult | null = null;
    let latestPresentation: PresentationPayload | null = null;
    let latestCue: ExpressionBlend | undefined;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() || '';

      for (const block of blocks) {
        const line = block
          .split('\n')
          .find((l) => l.startsWith('data:'));
        if (!line) continue;

        let evt: any;
        try {
          evt = JSON.parse(line.slice(5).trim());
        } catch {
          continue;
        }

        if (evt.type === 'ack') {
          callbacks.onAck?.(String(evt.tier || 'fast'));
        } else if (evt.type === 'status') {
          callbacks.onStatus?.(String(evt.phase || ''), String(evt.message || ''));
        } else if (evt.type === 'sources_preview') {
          callbacks.onSourcesPreview?.(
            Array.isArray(evt.sources) ? evt.sources : [],
            String(evt.groundingMode || 'live-search')
          );
        } else if (evt.type === 'companion_cue' && evt.cue) {
          latestCue = evt.cue as ExpressionBlend;
          callbacks.onCompanionCue?.(latestCue);
        } else if (evt.type === 'text_delta' && typeof evt.delta === 'string') {
          accumulatedText += evt.delta;
          callbacks.onTextDelta?.(accumulatedText, evt.delta);
        } else if (evt.type === 'sentence_ready' && typeof evt.sentence === 'string') {
          const sentenceCue = evt.companionCue
            ? (evt.companionCue as ExpressionBlend)
            : latestCue;
          callbacks.onSentenceReady?.(
            evt.sentence,
            Number(evt.index || 0),
            sentenceCue
          );
        } else if (evt.type === 'presentation' && evt.presentation) {
          latestPresentation = evt.presentation;
          callbacks.onPresentation?.(
            evt.presentation,
            evt.targetView || null,
            evt.focusCardId || null
          );
        } else if (evt.type === 'presentation_patch' && Array.isArray(evt.metadata)) {
          callbacks.onPresentationPatch?.(evt.metadata);
        } else if (evt.type === 'done') {
          finalDone = {
            response: String(evt.response || accumulatedText || ''),
            mode: evt.mode === 'intelligence' ? 'intelligence' : 'companion',
            presentationAction: evt.presentationAction || 'keep',
            presentation: evt.presentation || latestPresentation || null,
            focusCardId: evt.focusCardId || null,
            targetView: evt.targetView || null,
            companionCue: evt.companionCue || latestCue,
            modelUsed: evt.modelUsed,
            latencyMs: evt.latencyMs,
          };
        } else if (evt.type === 'error') {
          throw new Error(String(evt.error || 'Streaming error occurred.'));
        }
      }
    }

    if (!finalDone) {
      throw new Error('Response stream ended unexpectedly.');
    }

    return finalDone;
  }
}
