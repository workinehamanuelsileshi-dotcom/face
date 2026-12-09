import {
  PresentationCard,
  PresentationPayload,
  PresentationViewType,
  SpatialSlot,
} from '../types';

export interface SpatialGazeBias {
  x: number;
  y: number;
}

const VIEW_LABELS: Record<PresentationViewType, string> = {
  overview: 'Overview',
  statistics: 'Numbers',
  comparison: 'Compare',
  timeline: 'Timeline',
  diagram: 'Diagram',
  map: 'Map',
  sources: 'Sources',
};

export class SpatialPresentationEngine {
  static getViewLabel(view: PresentationViewType): string {
    return VIEW_LABELS[view] || 'Overview';
  }

  /**
   * Computes only the views actually backed by real structured content in the payload
   * so we never display empty views or show every component at once.
   */
  static resolveAvailableViews(payload: PresentationPayload): PresentationViewType[] {
    const views: PresentationViewType[] = ['overview'];

    if (
      (payload.chart && payload.chart.data && payload.chart.data.length > 0) ||
      payload.cards.some((c) => c.kind === 'statistics' || (c.metrics && c.metrics.length > 0))
    ) {
      views.push('statistics');
    }

    if (
      payload.comparison &&
      payload.comparison.columns.length > 1 &&
      payload.comparison.rows.length > 0
    ) {
      views.push('comparison');
    }

    if (payload.timeline && payload.timeline.length > 0) {
      views.push('timeline');
    }

    if (payload.diagram && payload.diagram.length > 0) {
      views.push('diagram');
    }

    if (payload.mapPoints && payload.mapPoints.length > 0) {
      views.push('map');
    }

    if (payload.sources.length > 0 || payload.dataStatus.mode !== 'live-search') {
      views.push('sources');
    }

    return Array.from(new Set(views));
  }

  /**
   * Assigns clean balanced spatial slots around the central presenter character.
   */
  static layoutCards(cards: PresentationCard[]): Array<PresentationCard & { resolvedSlot: SpatialSlot }> {
    const fallbackOrder: SpatialSlot[] = ['left', 'right', 'top-left', 'top-right', 'bottom'];
    const used = new Set<SpatialSlot>();

    return cards.slice(0, 5).map((card, index) => {
      let slot = card.spatialSlot;
      if (!slot || used.has(slot)) {
        slot = fallbackOrder.find((s) => !used.has(s)) || fallbackOrder[index % fallbackOrder.length];
      }
      used.add(slot);
      return {
        ...card,
        resolvedSlot: slot,
      };
    });
  }

  /**
   * Maps the currently focused card slot or active view to a subtle presenter gaze direction
   * so the Face naturally directs attention toward the visual being explained.
   */
  static getPresenterGazeBias(
    focusedSlot?: SpatialSlot | null,
    activeView?: PresentationViewType
  ): SpatialGazeBias {
    if (focusedSlot === 'left' || focusedSlot === 'top-left') {
      return { x: -5.5, y: focusedSlot === 'top-left' ? -2.4 : 0.4 };
    }
    if (focusedSlot === 'right' || focusedSlot === 'top-right') {
      return { x: 5.5, y: focusedSlot === 'top-right' ? -2.4 : 0.4 };
    }
    if (focusedSlot === 'bottom') {
      return { x: 0, y: 2.8 };
    }
    if (activeView === 'statistics' || activeView === 'comparison' || activeView === 'map') {
      return { x: 3.4, y: 0.4 };
    }
    return { x: 0, y: 0 };
  }
}
