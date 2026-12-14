import { IntentClassificationResult, PresentationPayload } from '../types';

export type LatencyTier = 'fast-companion' | 'contextual-followup' | 'grounded-research';

export interface TurnLatencyMetrics {
  ackMs?: number;
  ttftMs?: number;
  firstAudioMs?: number;
  totalMs?: number;
}

const CLIENT_PRESENTATION_CACHE = new Map<
  string,
  { expiresAt: number; presentation: PresentationPayload; response: string }
>();

/**
 * Classifies request latency budgets, caches reusable research/news presentations,
 * and records real end-to-end timing metrics without blocking UI animations.
 */
export class ResponseLatencyController {
  static resolveTier(intent: IntentClassificationResult): LatencyTier {
    if (intent.requiresRealWorldResearch) return 'grounded-research';
    if (intent.recommendedMode === 'intelligence') return 'contextual-followup';
    return 'fast-companion';
  }

  static getTimeoutMs(tier: LatencyTier): number {
    if (tier === 'fast-companion') return 20000;
    if (tier === 'contextual-followup') return 36000;
    return 46000;
  }

  static getCachedPresentation(query: string): {
    presentation: PresentationPayload;
    response: string;
  } | null {
    const key = query.trim().toLowerCase().replace(/\s+/g, ' ');
    const hit = CLIENT_PRESENTATION_CACHE.get(key);
    if (!hit) return null;
    if (Date.now() > hit.expiresAt) {
      CLIENT_PRESENTATION_CACHE.delete(key);
      return null;
    }
    return {
      presentation: hit.presentation,
      response: hit.response,
    };
  }

  static cachePresentation(
    query: string,
    presentation: PresentationPayload,
    response: string
  ): void {
    const key = query.trim().toLowerCase().replace(/\s+/g, ' ');
    if (CLIENT_PRESENTATION_CACHE.size > 24) {
      const oldest = CLIENT_PRESENTATION_CACHE.keys().next().value;
      if (oldest !== undefined) CLIENT_PRESENTATION_CACHE.delete(oldest);
    }
    CLIENT_PRESENTATION_CACHE.set(key, {
      expiresAt: Date.now() + 2 * 60 * 1000,
      presentation,
      response,
    });
  }
}
