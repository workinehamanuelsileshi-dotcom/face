import React from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
} from 'lucide-react';
import {
  ChartSeriesPoint,
  CommunicationState,
  PresentationCard,
  PresentationMode,
  PresentationPayload,
  PresentationViewType,
  Theme,
} from '../types';
import { SpatialPresentationEngine } from '../engines/SpatialPresentationEngine';
import { SpatialPresenterCharacter } from './SpatialPresenterCharacter';
import { InteractiveInformationCard } from './InteractiveInformationCard';
import { SpatialDataChart } from './SpatialDataChart';
import { SpatialComparisonView } from './SpatialComparisonView';
import { SpatialTimelineDiagram } from './SpatialTimelineDiagram';
import { SpatialMapView } from './SpatialMapView';

interface SpatialPresentationStageProps {
  mode: PresentationMode;
  theme: Theme;
  faceState: CommunicationState;
  statusLabel: string;
  speechAmplitude: number;
  isSpeaking: boolean;
  acknowledgmentNonce: number;
  reducedMotion: boolean;
  isFetchingResearch: boolean;
  camera: {
    cameraDepth: number;
    tiltX: number;
    tiltY: number;
    characterScale: number;
    bodyReveal: number;
    stageReveal: number;
    isTransitioning: boolean;
  };
  presenterGazeBias: { x: number; y: number };
  presenterPosture: 'neutral' | 'presenting' | 'listening' | 'paused';
  activePresentation: PresentationPayload | null;
  activeView: PresentationViewType;
  selectedCardId: string | null;
  expandedCardId: string | null;
  selectedChartPoint: ChartSeriesPoint | null;
  isPausedForReading: boolean;
  onFaceSingleTap: () => void;
  onFaceInterruptSpeaking: () => void;
  onSelectView: (view: PresentationViewType) => void;
  onStepSection: (dir: 1 | -1) => void;
  onSelectCard: (id: string) => void;
  onToggleExpandCard: (id: string) => void;
  onSelectChartPoint: (point: ChartSeriesPoint) => void;
  onAskAboutSelection: (prompt: string) => void;
  onPauseOrResume: () => void;
  onClosePresentation: () => void;
}

export const SpatialPresentationStage: React.FC<SpatialPresentationStageProps> = ({
  mode,
  theme,
  faceState,
  statusLabel,
  speechAmplitude,
  isSpeaking,
  acknowledgmentNonce,
  reducedMotion,
  isFetchingResearch,
  camera,
  presenterGazeBias,
  presenterPosture,
  activePresentation,
  activeView,
  selectedCardId,
  expandedCardId,
  selectedChartPoint,
  isPausedForReading,
  onFaceSingleTap,
  onFaceInterruptSpeaking,
  onSelectView,
  onStepSection,
  onSelectCard,
  onToggleExpandCard,
  onSelectChartPoint,
  onAskAboutSelection,
  onPauseOrResume,
  onClosePresentation,
}) => {
  const showSpatialOverlay =
    Boolean(activePresentation) && camera.stageReveal > 0.04;

  const laidOutCards = activePresentation
    ? SpatialPresentationEngine.layoutCards(activePresentation.cards)
    : [];

  const leftCards = laidOutCards.filter(
    (c) => c.resolvedSlot === 'left' || c.resolvedSlot === 'top-left'
  );
  const rightCards = laidOutCards.filter(
    (c) =>
      c.resolvedSlot === 'right' ||
      c.resolvedSlot === 'top-right' ||
      c.resolvedSlot === 'bottom'
  );

  const handleAskCard = (card: PresentationCard) => {
    onSelectCard(card.id);
    onAskAboutSelection(`Explain the "${card.title}" card in more detail.`);
  };

  const handleExplainChartPoint = (point: ChartSeriesPoint) => {
    onSelectChartPoint(point);
    onAskAboutSelection(
      `What does the "${point.label}" data point (${
        point.formattedValue || `${point.value}${point.unit || ''}`
      }) mean in this chart?`
    );
  };

  const stageGridColor =
    theme === 'dark' ? 'rgba(255,255,255,0.045)' : 'rgba(17,17,17,0.045)';

  return (
    <div
      className="relative flex-1 w-full flex flex-col items-center justify-center min-h-0 px-4 sm:px-6 lg:px-10 overflow-hidden"
      style={{ perspective: '1400px' }}
    >
      {/* Subtle 3D Studio Floor & Spatial Grid (fades in smoothly only when camera pulls back) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
        style={{ opacity: camera.stageReveal }}
      >
        <div
          className="absolute inset-x-[-10%] bottom-[-18%] h-[58%]"
          style={{
            transform: `rotateX(72deg) translate3d(${camera.tiltX * -3}px, 0, -120px)`,
            transformOrigin: 'center bottom',
            backgroundImage: `linear-gradient(to right, ${stageGridColor} 1px, transparent 1px), linear-gradient(to bottom, ${stageGridColor} 1px, transparent 1px)`,
            backgroundSize: '64px 64px',
            maskImage:
              'radial-gradient(ellipse 75% 65% at 50% 45%, black 20%, transparent 80%)',
            WebkitMaskImage:
              'radial-gradient(ellipse 75% 65% at 50% 45%, black 20%, transparent 80%)',
          }}
        />
      </div>

      {/* Presentation Top Control Bar (visible only in Spatial Intelligence Mode) */}
      {showSpatialOverlay && activePresentation && (
        <div
          className="relative z-20 w-full max-w-[1220px] mx-auto mb-3 sm:mb-4 flex flex-wrap items-center justify-between gap-2.5"
          style={{
            opacity: camera.stageReveal,
            transform: `translate3d(0, ${(1 - camera.stageReveal) * -12}px, 0)`,
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onClosePresentation}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#161618] border border-[#EAEAEA] dark:border-zinc-800 text-xs font-medium text-[#111111] dark:text-zinc-100 hover:bg-[#F7F7F7] dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to Face</span>
            </button>

            <div className="hidden md:flex items-center gap-2 text-xs text-[#76767C] dark:text-zinc-400 truncate">
              <span className="font-medium text-[#111111] dark:text-zinc-200 truncate max-w-[260px]">
                {activePresentation.title}
              </span>
              {activePresentation.dataStatus.mode !== 'live-search' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Model knowledge</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto max-w-full">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-white/90 dark:bg-[#161618]/90 border border-[#EAEAEA] dark:border-zinc-800">
              {activePresentation.availableViews.map((view) => {
                const isActive = activeView === view;
                return (
                  <button
                    key={view}
                    type="button"
                    onClick={() => onSelectView(view)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-[#111111] dark:bg-zinc-100 text-white dark:text-[#111111]'
                        : 'text-[#4A4A4F] dark:text-zinc-400 hover:text-[#111111] dark:hover:text-zinc-100'
                    }`}
                  >
                    {SpatialPresentationEngine.getViewLabel(view)}
                  </button>
                );
              })}
            </div>

            {activePresentation.availableViews.length > 1 && (
              <div className="hidden sm:flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onStepSection(-1)}
                  aria-label="Previous presentation section"
                  className="h-8 w-8 rounded-lg bg-white dark:bg-[#161618] border border-[#EAEAEA] dark:border-zinc-800 flex items-center justify-center text-[#111111] dark:text-zinc-200 hover:bg-[#F7F7F7] dark:hover:bg-zinc-800 transition-colors"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onStepSection(1)}
                  aria-label="Next presentation section"
                  className="h-8 w-8 rounded-lg bg-white dark:bg-[#161618] border border-[#EAEAEA] dark:border-zinc-800 flex items-center justify-center text-[#111111] dark:text-zinc-200 hover:bg-[#F7F7F7] dark:hover:bg-zinc-800 transition-colors"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {(isSpeaking || isPausedForReading) && (
              <button
                type="button"
                onClick={onPauseOrResume}
                aria-label={isSpeaking ? 'Pause explanation to read' : 'Resume'}
                title={isSpeaking ? 'Pause explanation' : 'Paused for reading'}
                className="h-8 px-2.5 rounded-lg bg-white dark:bg-[#161618] border border-[#EAEAEA] dark:border-zinc-800 flex items-center gap-1.5 text-xs font-medium text-[#111111] dark:text-zinc-200 hover:bg-[#F7F7F7] dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
              >
                {isSpeaking ? (
                  <>
                    <Pause className="w-3 h-3" />
                    <span className="hidden sm:inline">Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3 h-3" />
                    <span className="hidden sm:inline">Paused</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main 3D Stage */}
      <div
        className="relative z-10 w-full max-w-[1260px] mx-auto flex-1 flex items-center justify-center min-h-0"
        style={{
          transformStyle: 'preserve-3d',
          transform:
            mode === 'intelligence'
              ? `rotateY(${camera.tiltX}deg) rotateX(${camera.tiltY}deg)`
              : 'none',
        }}
      >
        {mode === 'companion' && !showSpatialOverlay ? (
          /* MODE A: Close-up Face-Only Companion Experience */
          <div className="flex flex-col items-center justify-center">
            <SpatialPresenterCharacter
              state={faceState}
              theme={theme}
              speechAmplitude={speechAmplitude}
              isSpeaking={isSpeaking}
              acknowledgmentNonce={acknowledgmentNonce}
              characterScale={camera.characterScale}
              bodyReveal={camera.bodyReveal}
              presenterGazeBias={presenterGazeBias}
              presenterPosture={presenterPosture}
              reducedMotion={reducedMotion}
              onSingleTap={onFaceSingleTap}
              onInterruptSpeaking={onFaceInterruptSpeaking}
            />

            <div className="mt-5 h-5 flex items-center justify-center">
              {(isFetchingResearch || statusLabel) && (
                <span
                  className={`text-xs font-medium tracking-wide transition-opacity duration-300 ${
                    faceState === 'listening'
                      ? 'text-[#647F9B] dark:text-[#7894B2]'
                      : 'text-[#A6A6A6] dark:text-zinc-500'
                  }`}
                >
                  {isFetchingResearch ? 'Researching live sources' : statusLabel}
                </span>
              )}
            </div>
          </div>
        ) : (
          /* MODE B: Pulled-Back Spatial Intelligence Presentation Environment */
          <div className="w-full h-full flex flex-col lg:grid lg:grid-cols-[minmax(260px,340px)_minmax(220px,280px)_minmax(300px,1fr)] items-center gap-4 sm:gap-6 overflow-y-auto lg:overflow-visible py-2">
            {/* Left Spatial Wing (Primary Narrative / Findings Cards) */}
            <div
              className="w-full order-2 lg:order-1 space-y-3"
              style={{
                opacity: camera.stageReveal,
                transform: `translate3d(${(1 - camera.stageReveal) * -28}px, 0, ${
                  camera.stageReveal * 18
                }px)`,
              }}
            >
              {leftCards.map((card) => (
                <InteractiveInformationCard
                  key={card.id}
                  card={card}
                  sources={activePresentation?.sources || []}
                  isSelected={selectedCardId === card.id}
                  isExpanded={expandedCardId === card.id}
                  onSelect={() => onSelectCard(card.id)}
                  onToggleExpand={() => onToggleExpandCard(card.id)}
                  onAskAboutCard={handleAskCard}
                />
              ))}
            </div>

            {/* Center Presenter Character (Always visible, speaking, gesturing, and gazing) */}
            <div className="order-1 lg:order-2 flex flex-col items-center justify-center shrink-0">
              <div className="h-[260px] sm:h-[310px] flex items-center justify-center">
                <SpatialPresenterCharacter
                  state={faceState}
                  theme={theme}
                  speechAmplitude={speechAmplitude}
                  isSpeaking={isSpeaking}
                  acknowledgmentNonce={acknowledgmentNonce}
                  characterScale={camera.characterScale}
                  bodyReveal={camera.bodyReveal}
                  presenterGazeBias={presenterGazeBias}
                  presenterPosture={presenterPosture}
                  reducedMotion={reducedMotion}
                  onSingleTap={onFaceSingleTap}
                  onInterruptSpeaking={onFaceInterruptSpeaking}
                />
              </div>

              <div className="mt-1 h-5 flex items-center justify-center">
                {(isFetchingResearch || statusLabel) && (
                  <span
                    className={`text-xs font-medium tracking-wide ${
                      faceState === 'listening'
                        ? 'text-[#647F9B] dark:text-[#7894B2]'
                        : 'text-[#A6A6A6] dark:text-zinc-500'
                    }`}
                  >
                    {isFetchingResearch
                      ? 'Updating research'
                      : isPausedForReading
                      ? 'Paused for reading'
                      : statusLabel}
                  </span>
                )}
              </div>
            </div>

            {/* Right / Main Spatial Intelligence Plane (Selected View: Overview Cards, Chart, Comparison, Timeline, Diagram, Map, or Sources) */}
            <div
              className="w-full order-3 space-y-3 max-h-none lg:max-h-[64vh] lg:overflow-y-auto pr-0.5"
              style={{
                opacity: camera.stageReveal,
                transform: `translate3d(${(1 - camera.stageReveal) * 28}px, 0, ${
                  camera.stageReveal * 24
                }px)`,
              }}
            >
              {activePresentation?.dataStatus.notice && (
                <div className="px-3.5 py-2 rounded-xl bg-white/85 dark:bg-[#161618]/85 border border-[#EAEAEA] dark:border-zinc-800 text-[11px] text-[#76767C] dark:text-zinc-400">
                  {activePresentation.dataStatus.notice}
                </div>
              )}

              {activeView === 'overview' && (
                <>
                  {activePresentation?.chart && (
                    <SpatialDataChart
                      chart={activePresentation.chart}
                      sources={activePresentation.sources}
                      theme={theme}
                      selectedPoint={selectedChartPoint}
                      onSelectPoint={onSelectChartPoint}
                      onExplainPoint={handleExplainChartPoint}
                    />
                  )}
                  {rightCards.map((card) => (
                    <InteractiveInformationCard
                      key={card.id}
                      card={card}
                      sources={activePresentation?.sources || []}
                      isSelected={selectedCardId === card.id}
                      isExpanded={expandedCardId === card.id}
                      onSelect={() => onSelectCard(card.id)}
                      onToggleExpand={() => onToggleExpandCard(card.id)}
                      onAskAboutCard={handleAskCard}
                    />
                  ))}
                  {!activePresentation?.chart &&
                    activePresentation?.comparison && (
                      <SpatialComparisonView
                        comparison={activePresentation.comparison}
                        onAskComparison={onAskAboutSelection}
                      />
                    )}
                </>
              )}

              {activeView === 'statistics' && (
                <>
                  {activePresentation?.chart && (
                    <SpatialDataChart
                      chart={activePresentation.chart}
                      sources={activePresentation.sources}
                      theme={theme}
                      selectedPoint={selectedChartPoint}
                      onSelectPoint={onSelectChartPoint}
                      onExplainPoint={handleExplainChartPoint}
                    />
                  )}
                  {laidOutCards
                    .filter(
                      (c) =>
                        c.kind === 'statistics' ||
                        (c.metrics && c.metrics.length > 0)
                    )
                    .map((card) => (
                      <InteractiveInformationCard
                        key={card.id}
                        card={card}
                        sources={activePresentation?.sources || []}
                        isSelected={selectedCardId === card.id}
                        isExpanded={expandedCardId === card.id}
                        onSelect={() => onSelectCard(card.id)}
                        onToggleExpand={() => onToggleExpandCard(card.id)}
                        onAskAboutCard={handleAskCard}
                      />
                    ))}
                </>
              )}

              {activeView === 'comparison' &&
                activePresentation?.comparison && (
                  <SpatialComparisonView
                    comparison={activePresentation.comparison}
                    onAskComparison={onAskAboutSelection}
                  />
                )}

              {(activeView === 'timeline' || activeView === 'diagram') && (
                <SpatialTimelineDiagram
                  mode={activeView}
                  timeline={activePresentation?.timeline}
                  diagram={activePresentation?.diagram}
                  onExplainItem={onAskAboutSelection}
                />
              )}

              {activeView === 'map' && activePresentation?.mapPoints && (
                <SpatialMapView
                  points={activePresentation.mapPoints}
                  theme={theme}
                  onExplainLocation={onAskAboutSelection}
                />
              )}

              {activeView === 'sources' && activePresentation && (
                <div className="rounded-2xl bg-white/95 dark:bg-[#161618]/95 border border-[#EAEAEA] dark:border-zinc-800 p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm sm:text-base font-semibold text-[#111111] dark:text-zinc-100">
                      Sources & Verification
                    </h3>
                    <span className="text-[11px] font-medium text-[#76767C] dark:text-zinc-400">
                      {activePresentation.dataStatus.mode === 'live-search'
                        ? 'Live Search Grounded'
                        : 'Model Knowledge'}
                    </span>
                  </div>

                  {activePresentation.sources.length === 0 ? (
                    <p className="text-xs leading-relaxed text-[#4A4A4F] dark:text-zinc-300">
                      No external URLs were attached to this response. Figures without an explicit source citation should be treated as analytical estimates.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#EAEAEA] dark:divide-zinc-800">
                      {activePresentation.sources.map((src, idx) => (
                        <li key={idx} className="py-2.5 first:pt-0 last:pb-0">
                          <a
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group flex items-start justify-between gap-2 text-xs font-medium text-[#111111] dark:text-zinc-100 hover:text-[#647F9B] dark:hover:text-[#7894B2]"
                          >
                            <span className="leading-snug">
                              [{idx + 1}] {src.title}
                            </span>
                            <ArrowUpRight className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#76767C]" />
                          </a>
                          <div className="mt-0.5 text-[11px] text-[#76767C] dark:text-zinc-400 truncate">
                            {src.url}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
