import {
  CardSemanticCategory,
  ExplanationCardKind,
  ExplanationDepth,
  ExplanationSectionType,
  PresentationCard,
  PresentationPayload,
} from '../types';

const SECTION_LABELS: Record<ExplanationSectionType, string> = {
  context: 'Context',
  overview: 'Foundation',
  how_it_works: 'Step-by-Step',
  mechanisms: 'Underlying Mechanism',
  key_points: 'Key Points',
  visual_breakdown: 'Visual Demonstration',
  examples: 'Real-World Example',
  deeper_insights: 'Deeper Insights',
  evidence: 'Evidence & Sources',
  conclusion: 'Summary',
};

const KIND_DEFAULT_SECTION: Record<ExplanationCardKind, ExplanationSectionType> = {
  concept: 'overview',
  process: 'how_it_works',
  data: 'visual_breakdown',
  comparison: 'visual_breakdown',
  timeline: 'visual_breakdown',
  evidence: 'evidence',
  example: 'examples',
  insight: 'deeper_insights',
};

export class ExplanationStructureEngine {
  static getSectionLabel(section: ExplanationSectionType): string {
    return SECTION_LABELS[section] || 'Foundation';
  }

  static resolveCardExplanationKind(card: PresentationCard): ExplanationCardKind {
    if (card.explanationKind) return card.explanationKind;
    switch (card.kind) {
      case 'process':
      case 'diagram':
        return 'process';
      case 'statistics':
        return 'data';
      case 'comparison':
        return 'comparison';
      case 'timeline':
        return 'timeline';
      case 'evidence':
        return 'evidence';
      case 'example':
        return 'example';
      case 'concept':
        return 'concept';
      case 'conclusion':
      case 'insight':
      default:
        return card.processStages?.length ? 'process' : 'insight';
    }
  }

  static resolveCardCategory(card: PresentationCard): CardSemanticCategory {
    if (card.cardCategory) return card.cardCategory;
    if (card.kind === 'statistics' || card.explanationKind === 'data' || (card.metrics && card.metrics.length > 0)) {
      return 'data';
    }
    if (card.kind === 'comparison' || card.explanationKind === 'comparison') {
      return 'comparison';
    }
    if (card.kind === 'sources' || card.kind === 'evidence' || card.explanationKind === 'evidence') {
      return 'source';
    }
    if (card.kind === 'conclusion' || card.sectionType === 'conclusion') {
      return 'summary';
    }
    if (card.kind === 'concept' || card.kind === 'process' || card.explanationKind === 'concept' || card.explanationKind === 'process') {
      return 'concept';
    }
    return 'research';
  }

  static normalizeExplainerPayload(
    payload: PresentationPayload,
    fallbackDepth: ExplanationDepth = 'standard'
  ): PresentationPayload {
    const baseNormalizedCards: PresentationCard[] = payload.cards.map((card, idx) => {
      const explanationKind = this.resolveCardExplanationKind(card);
      const cardCategory = this.resolveCardCategory(card);
      const sectionType =
        card.sectionType ||
        KIND_DEFAULT_SECTION[explanationKind] ||
        (idx === 0 ? 'overview' : 'key_points');

      return {
        ...card,
        cardCategory,
        explanationKind,
        sectionType,
        speechSectionIndex:
          typeof card.speechSectionIndex === 'number' ? card.speechSectionIndex : idx,
      };
    });

    const isExplainer =
      payload.layoutType === 'explainer' ||
      payload.activeView === 'explainer' ||
      payload.cards.some((c) => Boolean(c.explanationKind || c.processStages || c.keyPoints || c.mechanismNote || c.deeperInsights));

    if (!isExplainer) {
      return {
        ...payload,
        cards: baseNormalizedCards,
      };
    }

    const normalizedCards = baseNormalizedCards;

    const detectedSections = new Set<ExplanationSectionType>(
      payload.explainerSections || []
    );
    if (detectedSections.size === 0) {
      normalizedCards.forEach((c) => {
        if (c.sectionType) detectedSections.add(c.sectionType);
      });
      if (payload.diagram?.length || payload.chart?.data?.length) {
        detectedSections.add('visual_breakdown');
      }
      if (payload.sources.length > 0) {
        detectedSections.add('evidence');
      }
    }

    const availableViews = Array.from(
      new Set([
        'explainer' as const,
        ...payload.availableViews.filter((v) => v !== 'explainer'),
      ])
    );

    return {
      ...payload,
      layoutType: 'explainer',
      activeView:
        payload.activeView === 'diagram' ||
        payload.activeView === 'statistics' ||
        payload.activeView === 'comparison' ||
        payload.activeView === 'timeline' ||
        payload.activeView === 'sources'
          ? payload.activeView
          : 'explainer',
      availableViews,
      explanationDepth: payload.explanationDepth || fallbackDepth,
      explainerSections: Array.from(detectedSections),
      cards: normalizedCards,
    };
  }
}
