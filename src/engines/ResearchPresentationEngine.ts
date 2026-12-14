import {
  PresentationCard,
  PresentationLayoutType,
  PresentationPayload,
} from '../types';

export interface StructuredResearchSummary {
  layoutType: PresentationLayoutType;
  confirmedCount: number;
  estimateCount: number;
  hasExternalSources: boolean;
  keyConclusions: PresentationCard[];
}

export class ResearchPresentationEngine {
  static resolveLayoutType(payload: PresentationPayload): PresentationLayoutType {
    if (payload.layoutType) return payload.layoutType;
    if (payload.news && payload.news.length > 0) return 'news';
    if (
      payload.activeView === 'explainer' ||
      payload.cards.some((c) => Boolean(c.explanationKind || c.processStages || c.keyPoints))
    ) {
      return 'explainer';
    }
    if (payload.comparison && payload.comparison.rows.length > 0) return 'comparison';
    if (payload.chart && payload.chart.data.length > 0) return 'data';
    return 'research';
  }

  static summarizeEvidence(payload: PresentationPayload): StructuredResearchSummary {
    const layoutType = this.resolveLayoutType(payload);
    let confirmedCount = 0;
    let estimateCount = 0;

    for (const card of payload.cards) {
      if (card.verification === 'verified') confirmedCount++;
      else if (card.verification === 'estimate') estimateCount++;
    }

    if (payload.news) {
      for (const art of payload.news) {
        confirmedCount += art.confirmedFacts.length;
      }
    }

    const keyConclusions = payload.cards.filter(
      (c) => c.kind === 'conclusion' || c.kind === 'insight'
    );

    return {
      layoutType,
      confirmedCount,
      estimateCount,
      hasExternalSources: payload.sources.length > 0,
      keyConclusions,
    };
  }
}
