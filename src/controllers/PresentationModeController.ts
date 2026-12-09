import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChartSeriesPoint,
  PresentationMode,
  PresentationPayload,
  PresentationViewType,
} from '../types';
import { SpatialPresentationEngine } from '../engines/SpatialPresentationEngine';

export function usePresentationModeController() {
  const [mode, setMode] = useState<PresentationMode>('companion');
  const [activePresentation, setActivePresentation] =
    useState<PresentationPayload | null>(null);
  const [activeView, setActiveView] = useState<PresentationViewType>('overview');
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [expandedCardId, setExpandedCardId] = useState<string | null>(null);
  const [selectedChartPoint, setSelectedChartPoint] =
    useState<ChartSeriesPoint | null>(null);
  const [isPausedForReading, setIsPausedForReading] = useState(false);

  const clearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (clearTimerRef.current) clearTimeout(clearTimerRef.current);
    };
  }, []);

  const openPresentation = useCallback(
    (payload: PresentationPayload, preferredView?: PresentationViewType) => {
      if (clearTimerRef.current) {
        clearTimeout(clearTimerRef.current);
        clearTimerRef.current = null;
      }

      const availableViews = SpatialPresentationEngine.resolveAvailableViews(payload);
      const nextView =
        preferredView && availableViews.includes(preferredView)
          ? preferredView
          : availableViews.includes(payload.activeView)
          ? payload.activeView
          : availableViews[0] || 'overview';

      const normalized: PresentationPayload = {
        ...payload,
        availableViews,
        activeView: nextView,
      };

      setActivePresentation(normalized);
      setActiveView(nextView);
      setSelectedCardId(payload.focusCardId || payload.cards[0]?.id || null);
      setExpandedCardId(null);
      setSelectedChartPoint(null);
      setIsPausedForReading(false);
      setMode('intelligence');
    },
    []
  );

  const closePresentation = useCallback(() => {
    setMode('companion');
    setSelectedCardId(null);
    setExpandedCardId(null);
    setSelectedChartPoint(null);
    setIsPausedForReading(false);

    if (clearTimerRef.current) clearTimeout(clearTimerRef.current);
    // Keep deck mounted briefly while camera glides back in, then unmount cleanly
    clearTimerRef.current = setTimeout(() => {
      setActivePresentation(null);
      setActiveView('overview');
    }, 760);
  }, []);

  const selectView = useCallback(
    (view: PresentationViewType) => {
      if (!activePresentation) return;
      if (!activePresentation.availableViews.includes(view)) return;
      setActiveView(view);
      setExpandedCardId(null);
    },
    [activePresentation]
  );

  const selectCard = useCallback((cardId: string | null) => {
    setSelectedCardId(cardId);
  }, []);

  const toggleExpandCard = useCallback((cardId: string) => {
    setSelectedCardId(cardId);
    setExpandedCardId((prev) => (prev === cardId ? null : cardId));
  }, []);

  const selectChartPoint = useCallback((point: ChartSeriesPoint | null) => {
    setSelectedChartPoint(point);
  }, []);

  const stepSection = useCallback(
    (direction: 1 | -1) => {
      if (!activePresentation || activePresentation.availableViews.length <= 1) return;
      const views = activePresentation.availableViews;
      const idx = views.indexOf(activeView);
      const nextIdx = (idx + direction + views.length) % views.length;
      setActiveView(views[nextIdx]);
      setExpandedCardId(null);
    },
    [activePresentation, activeView]
  );

  return {
    mode,
    activePresentation,
    activeView,
    selectedCardId,
    expandedCardId,
    selectedChartPoint,
    isPausedForReading,
    setIsPausedForReading,
    openPresentation,
    closePresentation,
    selectView,
    selectCard,
    toggleExpandCard,
    selectChartPoint,
    stepSection,
  };
}
