import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  FolderOpen,
  Layers,
  Minimize2,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  CharacterProfileId,
  ChartSeriesPoint,
  CommunicationState,
  ExplainerActionType,
  ExplainerSubjectDomain,
  ExplanationDepth,
  ExpressionAnimationPreferences,
  ExpressionBlend,
  InteractionPreferences,
  NewsArticleItem,
  PresentationCard,
  PresentationMode,
  PresentationPayload,
  PresentationViewType,
  RenderQualityMode,
  ResearchProgressSnapshot,
  SavedSpatialSpace,
  SpatialAnchorKind,
  SpatialSceneCommand,
  SpatialSelectionInfo,
  Theme,
} from '../types';
import { DEFAULT_CHARACTER_PROFILE_ID } from '../profiles/CharacterProfile';
import {
  DEFAULT_EXPRESSION_ANIMATION,
  DEFAULT_INTERACTION_PREFS,
} from '../utils/storage';
import { SpatialPresentationEngine } from '../engines/SpatialPresentationEngine';
import { RobotCanvas3D } from './RobotCanvas3D';
import { InteractiveInformationCard } from './InteractiveInformationCard';
import { InteractiveExplanationCard } from './InteractiveExplanationCard';
import { InteractiveNewsCard } from './InteractiveNewsCard';
import { SpatialDataChart } from './SpatialDataChart';
import { SpatialComparisonView } from './SpatialComparisonView';
import { SpatialTimelineDiagram } from './SpatialTimelineDiagram';
import { VisualProcessCanvas } from './VisualProcessCanvas';
import { SpatialMapView } from './SpatialMapView';
import { SpatialKnowledgeGraphView } from './SpatialKnowledgeGraphView';
import { SpatialSimulationControls } from './SpatialSimulationControls';

interface SpatialPresentationStageProps {
  mode: PresentationMode;
  theme: Theme;
  characterId?: CharacterProfileId;
  expressionAnimation?: ExpressionAnimationPreferences;
  interaction?: InteractionPreferences;
  faceState: CommunicationState;
  expressionBlend?: ExpressionBlend;
  statusLabel: string;
  speechAmplitude: number;
  isSpeaking: boolean;
  acknowledgmentNonce: number;
  reducedMotion: boolean;
  isFetchingResearch: boolean;
  researchState: ResearchProgressSnapshot;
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
  canResumeExplanation: boolean;
  explanationDepth: ExplanationDepth;
  activeSentenceIndex: number;
  activeProcessStepIndex: number;
  spokenText: string;
  lastUserMessage?: string;
  renderQuality: RenderQualityMode;
  selected3DObject: SpatialSelectionInfo | null;
  hovered3DObject: SpatialSelectionInfo | null;
  explainerDomain: ExplainerSubjectDomain;
  sceneCommand: SpatialSceneCommand | null;
  onFaceSingleTap: () => void;
  onFaceInterruptSpeaking: () => void;
  onSelectView: (view: PresentationViewType) => void;
  onStepSection: (dir: 1 | -1) => void;
  onSelectCard: (id: string) => void;
  onSelectSpatialTarget: (id: string, kind: SpatialAnchorKind) => void;
  onSelect3DObject: (info: SpatialSelectionInfo | null) => void;
  onHover3DObject: (info: SpatialSelectionInfo | null) => void;
  onDomainResolved: (domain: ExplainerSubjectDomain) => void;
  onDispatchSceneCommand: (cmd: Omit<SpatialSceneCommand, 'nonce'>) => void;
  onSetRenderQuality: (q: RenderQualityMode) => void;
  onAskAboutSelected3DObject: (info?: SpatialSelectionInfo | null) => void;
  onToggleExpandCard: (id: string) => void;
  onSelectChartPoint: (point: ChartSeriesPoint) => void;
  onAskAboutSelection: (prompt: string) => void;
  onSetExplanationDepth: (depth: ExplanationDepth) => void;
  onExplainerAction: (
    action: ExplainerActionType,
    card?: PresentationCard | null,
    stageTitle?: string
  ) => void;
  onPauseOrResume: () => void;
  onClosePresentation: () => void;
  simulationValues?: Record<string, number>;
  onSimulationParamChange?: (paramId: string, value: number) => void;
  onResetSimulationParams?: () => void;
  isExploded?: boolean;
  isolatedObjectId?: string | null;
  hiddenObjectIds?: string[];
  selectedGraphEntityId?: string | null;
  onSelectGraphEntity?: (entityId: string) => void;
  savedSpaces?: SavedSpatialSpace[];
  isSavingSpace?: boolean;
  onSaveCurrentSpace?: () => void;
  onOpenSavedSpace?: (space: SavedSpatialSpace) => void;
  onDeleteSavedSpace?: (spaceId: string) => void;
}

const DEPTH_OPTIONS: Array<{ value: ExplanationDepth; label: string }> = [
  { value: 'quick', label: 'Quick' },
  { value: 'standard', label: 'Standard' },
  { value: 'deep', label: 'Deep' },
];

const DOMAIN_LABELS: Record<ExplainerSubjectDomain, string> = {
  physics: 'Physics 3D',
  math: 'Mathematical 3D',
  business: 'Strategy 3D',
  technology: 'Systems 3D',
  biology: 'Bio 3D',
  research: 'Research 3D',
  general: 'Spatial 3D',
};

const QUALITY_CYCLE: RenderQualityMode[] = ['auto', 'high', 'eco'];

export const SpatialPresentationStage: React.FC<SpatialPresentationStageProps> = ({
  mode,
  theme,
  characterId = DEFAULT_CHARACTER_PROFILE_ID,
  expressionAnimation = DEFAULT_EXPRESSION_ANIMATION,
  interaction = DEFAULT_INTERACTION_PREFS,
  faceState,
  expressionBlend,
  statusLabel,
  speechAmplitude,
  isSpeaking,
  acknowledgmentNonce,
  reducedMotion,
  isFetchingResearch,
  researchState,
  camera,
  presenterGazeBias,
  presenterPosture,
  activePresentation,
  activeView,
  selectedCardId,
  expandedCardId,
  selectedChartPoint,
  isPausedForReading,
  canResumeExplanation,
  explanationDepth,
  activeSentenceIndex,
  activeProcessStepIndex,
  spokenText,
  lastUserMessage = '',
  renderQuality,
  selected3DObject,
  hovered3DObject,
  explainerDomain,
  sceneCommand,
  onFaceSingleTap,
  onFaceInterruptSpeaking,
  onSelectView,
  onStepSection,
  onSelectCard,
  onSelectSpatialTarget,
  onSelect3DObject,
  onHover3DObject,
  onDomainResolved,
  onDispatchSceneCommand,
  onSetRenderQuality,
  onAskAboutSelected3DObject,
  onToggleExpandCard,
  onSelectChartPoint,
  onAskAboutSelection,
  onSetExplanationDepth,
  onExplainerAction,
  onPauseOrResume,
  onClosePresentation,
  simulationValues,
  onSimulationParamChange,
  onResetSimulationParams,
  isExploded = false,
  isolatedObjectId = null,
  hiddenObjectIds = [],
  selectedGraphEntityId = null,
  onSelectGraphEntity,
  savedSpaces = [],
  isSavingSpace = false,
  onSaveCurrentSpace,
  onOpenSavedSpace,
  onDeleteSavedSpace,
}) => {
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [spacesDrawerOpen, setSpacesDrawerOpen] = useState(false);

  const showSpatialOverlay =
    Boolean(activePresentation) && camera.stageReveal > 0.04;
  const isActiveResearching =
    researchState.phase === 'understanding' ||
    researchState.phase === 'investigation' ||
    researchState.phase === 'analysis';

  const isExplainerLayout =
    activePresentation?.layoutType === 'explainer' || activeView === 'explainer';

  const laidOutCards = activePresentation
    ? SpatialPresentationEngine.layoutCards(activePresentation.cards)
    : [];

  const newsArticles = activePresentation?.news || [];

  const handleAskCard = (card: PresentationCard) => {
    onSelectCard(card.id);
    onAskAboutSelection(`Explain the "${card.title}" finding in more detail.`);
  };

  const handleAskArticle = (article: NewsArticleItem) => {
    onSelectCard(article.id);
    onAskAboutSelection(
      `Explain the "${article.headline}" news report from ${article.publisher}.`
    );
  };

  const handleExplainChartPoint = (point: ChartSeriesPoint) => {
    onSelectChartPoint(point);
    onAskAboutSelection(
      `What does the "${point.label}" data point (${
        point.formattedValue || `${point.value}${point.unit || ''}`
      }) mean in this chart?`
    );
  };

  const activeStatusText = isActiveResearching
    ? researchState.stepLabel || 'Searching live sources'
    : isFetchingResearch
    ? activePresentation
      ? 'Updating live sources'
      : 'Researching live sources'
    : isPausedForReading
    ? 'Explanation paused'
    : statusLabel;

  const hasProcessDiagram = Boolean(
    activePresentation?.diagram?.length ||
      activePresentation?.cards.some((c) => c.processStages?.length)
  );

  const active3DPreview = hovered3DObject || selected3DObject;

  const cycleRenderQuality = () => {
    const idx = QUALITY_CYCLE.indexOf(renderQuality);
    const next = QUALITY_CYCLE[(idx + 1) % QUALITY_CYCLE.length];
    onSetRenderQuality(next);
  };

  const renderCardComponent = (card: PresentationCard, idx: number) => {
    const isSpeechSynced =
      isSpeaking &&
      isExplainerLayout &&
      (selectedCardId === card.id ||
        (typeof card.speechSectionIndex === 'number' &&
          card.speechSectionIndex === activeSentenceIndex));

    if (isExplainerLayout) {
      return (
        <InteractiveExplanationCard
          key={card.id}
          card={card}
          index={idx}
          sources={activePresentation?.sources || []}
          isSelected={selectedCardId === card.id}
          isExpanded={expandedCardId === card.id}
          isSpeechSynced={isSpeechSynced}
          reducedMotion={reducedMotion}
          onSelect={() => onSelectCard(card.id)}
          onToggleExpand={() => onToggleExpandCard(card.id)}
          onExplainerAction={(action, targetCard) =>
            onExplainerAction(action, targetCard)
          }
        />
      );
    }

    return (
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
    );
  };

  return (
    <div className="relative flex-1 w-full min-h-0 overflow-hidden flex flex-col">
      {/* Unified 3D World WebGL Canvas: Robot + Beveled Panels + 3D Chart + 3D Diagram + 3D Explainer */}
      <div className="absolute inset-0 z-0">
        <RobotCanvas3D
          mode={mode}
          theme={theme}
          characterId={characterId}
          expressionAnimation={expressionAnimation}
          interaction={interaction}
          faceState={faceState}
          expressionBlend={expressionBlend}
          researchPhase={researchState.phase}
          speechAmplitude={speechAmplitude}
          isSpeaking={isSpeaking}
          acknowledgmentNonce={acknowledgmentNonce}
          presenterGazeBias={presenterGazeBias}
          presenterPosture={presenterPosture}
          layoutType={activePresentation?.layoutType || null}
          activeView={activeView}
          selectedCardId={selectedCardId}
          hasSelectedChartPoint={Boolean(selectedChartPoint)}
          activeProcessStepIndex={activeProcessStepIndex}
          activeSentenceIndex={activeSentenceIndex}
          spokenText={spokenText}
          lastUserMessage={lastUserMessage}
          isPausedForReading={isPausedForReading}
          reducedMotion={reducedMotion}
          renderQuality={renderQuality}
          selected3DObject={selected3DObject}
          sceneCommand={sceneCommand}
          activePresentation={activePresentation}
          discoveredSources={researchState.discoveredSources}
          connectionPairs={researchState.connectionPairs}
          simulationValues={simulationValues}
          cameraFallback={{
            characterScale: camera.characterScale,
            bodyReveal: camera.bodyReveal,
          }}
          onSingleTap={onFaceSingleTap}
          onInterruptSpeaking={onFaceInterruptSpeaking}
          onSelectSpatialTarget={onSelectSpatialTarget}
          onSelect3DObject={onSelect3DObject}
          onHover3DObject={onHover3DObject}
          onDomainResolved={onDomainResolved}
          onDispatchSceneCommand={onDispatchSceneCommand}
          onAskAboutSelection={onAskAboutSelection}
        />
      </div>

      {/* Progressive Investigation Live Source Strip */}
      {isActiveResearching && !showSpatialOverlay && (
        <div className="pointer-events-none relative z-10 mt-auto px-4 pb-3 flex flex-col items-center gap-2">
          {researchState.discoveredSources.length > 0 && (
            <div className="pointer-events-auto max-w-[680px] w-full rounded-xl bg-white dark:bg-[#0A1628] border border-[#2563EB]/25 dark:border-[#22D3EE]/30 px-4 py-2.5">
              <div className="text-[11px] font-medium text-[#2563EB] dark:text-[#22D3EE]">
                {researchState.stepLabel}
              </div>
              <div className="mt-1 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
                {researchState.discoveredSources.slice(0, 4).map((src, idx) => (
                  <div
                    key={idx}
                    className="text-xs text-[#4A4A4F] dark:text-slate-200 truncate"
                  >
                    <span className="font-mono tabular-nums text-[11px] text-[#06B6D4] mr-1.5">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span>{src.title}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {activeStatusText && (
            <span className="text-xs font-medium tracking-wide text-[#2563EB] dark:text-[#22D3EE]">
              {activeStatusText}
            </span>
          )}
        </div>
      )}

      {/* Subtle Bottom Status Label in Close-Up Companion Mode */}
      {mode === 'companion' &&
        !isActiveResearching &&
        !showSpatialOverlay &&
        activeStatusText && (
          <div className="pointer-events-none relative z-10 mt-auto pb-3 flex justify-center">
            <span
              className={`text-xs font-medium tracking-wide transition-opacity duration-300 ${
                faceState === 'listening'
                  ? 'text-[#2563EB] dark:text-[#22D3EE]'
                  : 'text-[#8E8E95] dark:text-zinc-400'
              }`}
            >
              {activeStatusText}
            </span>
          </div>
        )}

      {/* Wide Spatial Presenter & True 3D Intelligence Layer */}
      {showSpatialOverlay && activePresentation && (
        <div
          className="pointer-events-none relative z-10 flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 pt-1 pb-2 flex flex-col min-h-0"
          style={{
            opacity: camera.stageReveal,
            transform: `translate3d(0, ${(1 - camera.stageReveal) * 12}px, 0)`,
          }}
        >
          {/* Top Navigation, 3D Controls & Depth Bar */}
          <div className="pointer-events-auto mb-3 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={onClosePresentation}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#0F213B] border border-[#EAEAEA] dark:border-[#2563EB]/30 text-xs font-medium text-[#111111] dark:text-slate-100 hover:bg-[#F7F7F7] dark:hover:bg-[#173055] transition-colors whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Return to Face</span>
              </button>

              <div className="hidden md:flex items-center gap-2 text-xs text-[#76767C] dark:text-slate-400 truncate">
                <span className="font-semibold text-[#111111] dark:text-slate-100 truncate max-w-[240px]">
                  {activePresentation.title}
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-[#2563EB] dark:text-[#22D3EE] whitespace-nowrap">
                  {DOMAIN_LABELS[explainerDomain]}
                </span>
                {activePresentation.documentName ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-[#2563EB] dark:text-[#22D3EE] truncate max-w-[140px]">
                      <FileText className="w-3 h-3 shrink-0" />
                      <span className="truncate">{activePresentation.documentName}</span>
                    </span>
                  </>
                ) : (
                  activePresentation.dataStatus.mode !== 'live-search' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#F59E0B] whitespace-nowrap">
                        Model knowledge
                      </span>
                    </>
                  )
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto max-w-full">
              {/* Explainer Depth Selector */}
              {isExplainerLayout && (
                <div
                  role="group"
                  aria-label="Explanation depth"
                  className="flex items-center gap-0.5 p-1 rounded-xl bg-white dark:bg-[#0A1628] border border-[#EAEAEA] dark:border-[#1E3354]"
                >
                  {DEPTH_OPTIONS.map((opt) => {
                    const isCurrent = explanationDepth === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => onSetExplanationDepth(opt.value)}
                        className={`px-2 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                          isCurrent
                            ? 'bg-[#0F213B] dark:bg-[#06B6D4] text-white'
                            : 'text-[#4A4A4F] dark:text-slate-400 hover:text-[#111111] dark:hover:text-slate-100'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Stage View Tabs */}
              <div className="flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#0A1628] border border-[#EAEAEA] dark:border-[#1E3354]">
                {activePresentation.availableViews.map((view) => {
                  const isActive = activeView === view;
                  return (
                    <button
                      key={view}
                      type="button"
                      onClick={() => onSelectView(view)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        isActive
                          ? 'bg-[#0F213B] dark:bg-[#2563EB] text-white'
                          : 'text-[#4A4A4F] dark:text-slate-400 hover:text-[#111111] dark:hover:text-slate-100'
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
                    className="h-8 w-8 rounded-lg bg-white dark:bg-[#0A1628] border border-[#EAEAEA] dark:border-[#1E3354] flex items-center justify-center text-[#111111] dark:text-slate-200 hover:bg-[#F7F7F7] dark:hover:bg-[#0F213B] transition-colors shrink-0"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onStepSection(1)}
                    aria-label="Next presentation section"
                    className="h-8 w-8 rounded-lg bg-white dark:bg-[#0A1628] border border-[#EAEAEA] dark:border-[#1E3354] flex items-center justify-center text-[#111111] dark:text-slate-200 hover:bg-[#F7F7F7] dark:hover:bg-[#0F213B] transition-colors shrink-0"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Direct 3D Camera & Model Controls */}
              <div
                role="group"
                aria-label="3D scene controls"
                className="flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#0A1628] border border-[#EAEAEA] dark:border-[#1E3354]"
              >
                <button
                  type="button"
                  onClick={() =>
                    onDispatchSceneCommand({
                      type: 'rotate_model',
                      targetId:
                        selected3DObject?.parentObjectId ||
                        selected3DObject?.id ||
                        'explainer_model',
                      deltaYaw: Math.PI * 0.35,
                      deltaPitch: 0,
                    })
                  }
                  title="Rotate 3D model"
                  aria-label="Rotate 3D model"
                  className="h-7 w-7 rounded-lg flex items-center justify-center text-[#4A4A4F] dark:text-slate-300 hover:bg-[#F7F7F7] dark:hover:bg-[#0F213B] transition-colors shrink-0"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onDispatchSceneCommand({
                      type: 'zoom_in',
                      targetId: selected3DObject?.id,
                    })
                  }
                  title="Zoom in"
                  aria-label="Zoom in 3D view"
                  className="h-7 w-7 rounded-lg flex items-center justify-center text-[#4A4A4F] dark:text-slate-300 hover:bg-[#F7F7F7] dark:hover:bg-[#0F213B] transition-colors shrink-0"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onDispatchSceneCommand({ type: 'zoom_out' })}
                  title="Zoom out"
                  aria-label="Zoom out 3D view"
                  className="h-7 w-7 rounded-lg flex items-center justify-center text-[#4A4A4F] dark:text-slate-300 hover:bg-[#F7F7F7] dark:hover:bg-[#0F213B] transition-colors shrink-0"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDispatchSceneCommand({
                      type: isExploded ? 'collapse_object' : 'expand_object',
                    });
                  }}
                  title={isExploded ? 'Collapse 3D assembly' : 'Explode 3D assembly'}
                  aria-label={isExploded ? 'Collapse 3D assembly' : 'Explode 3D assembly'}
                  className={`h-7 w-7 rounded-lg flex items-center justify-center transition-colors shrink-0 ${
                    isExploded
                      ? 'bg-[#0F213B] dark:bg-[#2563EB] text-white'
                      : 'text-[#4A4A4F] dark:text-slate-300 hover:bg-[#F7F7F7] dark:hover:bg-[#0F213B]'
                  }`}
                >
                  {isExploded ? (
                    <Minimize2 className="w-3.5 h-3.5" />
                  ) : (
                    <Layers className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDispatchSceneCommand({ type: 'show_whole_system' });
                  }}
                  title="Show whole system"
                  aria-label="Show whole system"
                  className={`h-7 w-7 rounded-lg flex items-center justify-center transition-colors shrink-0 ${
                    isolatedObjectId || hiddenObjectIds.length > 0
                      ? 'bg-[#0F213B] dark:bg-[#2563EB] text-white'
                      : 'text-[#4A4A4F] dark:text-slate-300 hover:bg-[#F7F7F7] dark:hover:bg-[#0F213B]'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDispatchSceneCommand({ type: 'reset_view' });
                  }}
                  title="Reset 3D view & panels"
                  aria-label="Reset 3D view"
                  className="h-7 w-7 rounded-lg flex items-center justify-center text-[#4A4A4F] dark:text-slate-300 hover:bg-[#F7F7F7] dark:hover:bg-[#0F213B] transition-colors shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={cycleRenderQuality}
                  title={`3D Quality: ${renderQuality}`}
                  aria-label={`Cycle 3D render quality, current ${renderQuality}`}
                  className="h-7 px-2 rounded-lg text-[11px] font-medium text-[#4A4A4F] dark:text-slate-300 hover:bg-[#F7F7F7] dark:hover:bg-[#0F213B] transition-colors whitespace-nowrap shrink-0 capitalize"
                >
                  {renderQuality}
                </button>
              </div>

              {onSaveCurrentSpace && (
                <div className="relative flex items-center gap-1">
                  <button
                    type="button"
                    disabled={isSavingSpace}
                    onClick={onSaveCurrentSpace}
                    title={
                      activePresentation.savedSpaceId
                        ? 'Update saved spatial workspace'
                        : 'Save spatial workspace'
                    }
                    className="h-8 px-2.5 rounded-lg bg-white dark:bg-[#0A1628] border border-[#EAEAEA] dark:border-[#1E3354] flex items-center gap-1.5 text-xs font-medium text-[#111111] dark:text-slate-200 hover:bg-[#F7F7F7] dark:hover:bg-[#0F213B] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                  >
                    {activePresentation.savedSpaceId ? (
                      <BookmarkCheck className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#22D3EE]" />
                    ) : (
                      <Bookmark className="w-3.5 h-3.5" />
                    )}
                    <span className="hidden sm:inline">
                      {isSavingSpace
                        ? 'Saving'
                        : activePresentation.savedSpaceId
                        ? 'Saved'
                        : 'Save'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSpacesDrawerOpen((v) => !v)}
                    title="Open saved research spaces"
                    aria-label="Open saved research spaces"
                    className={`h-8 px-2.5 rounded-lg border flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      spacesDrawerOpen
                        ? 'bg-[#0F213B] dark:bg-[#2563EB] border-[#2563EB] text-white'
                        : 'bg-white dark:bg-[#0A1628] border-[#EAEAEA] dark:border-[#1E3354] text-[#111111] dark:text-slate-200 hover:bg-[#F7F7F7] dark:hover:bg-[#0F213B]'
                    }`}
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Spaces</span>
                    {savedSpaces.length > 0 && (
                      <span className="font-mono tabular-nums text-[10px] opacity-80">
                        {savedSpaces.length}
                      </span>
                    )}
                  </button>
                </div>
              )}

              {(isSpeaking || isPausedForReading || canResumeExplanation) && (
                <button
                  type="button"
                  onClick={onPauseOrResume}
                  aria-label={isSpeaking ? 'Pause explanation' : 'Resume explanation'}
                  className={`h-8 px-2.5 rounded-lg border flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isPausedForReading
                      ? 'bg-[#0F213B] dark:bg-[#2563EB] border-[#2563EB]/40 text-white'
                      : 'bg-white dark:bg-[#0A1628] border-[#EAEAEA] dark:border-[#1E3354] text-[#111111] dark:text-slate-200 hover:bg-[#F7F7F7] dark:hover:bg-[#0F213B]'
                  }`}
                >
                  {isSpeaking ? (
                    <>
                      <Pause className="w-3 h-3" />
                      <span className="hidden sm:inline">Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3" />
                      <span className="hidden sm:inline">Resume</span>
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => setInspectorOpen((v) => !v)}
                aria-label={inspectorOpen ? 'Hide inspector drawer' : 'Show inspector drawer'}
                title={inspectorOpen ? 'Hide inspector' : 'Show inspector'}
                className="h-8 px-2.5 rounded-lg bg-white dark:bg-[#0A1628] border border-[#EAEAEA] dark:border-[#1E3354] flex items-center gap-1.5 text-xs font-medium text-[#111111] dark:text-slate-200 hover:bg-[#F7F7F7] dark:hover:bg-[#0F213B] transition-colors whitespace-nowrap shrink-0"
              >
                {inspectorOpen ? (
                  <PanelRightClose className="w-3.5 h-3.5" />
                ) : (
                  <PanelRightOpen className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">Inspector</span>
              </button>
            </div>
          </div>

          {/* Open Interactive 3D Workspace + Collapsible Semantic Inspector Drawer */}
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row lg:items-stretch lg:justify-between gap-4">
            {/* Unobstructed Interactive 3D Canvas Zone (pointer-events-none lets every click/drag/wheel reach WebGL directly) */}
            <div className="pointer-events-none flex-1 min-h-[210px] flex flex-col justify-end pb-1">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="flex flex-wrap items-end gap-3">
                  {active3DPreview ? (
                    <div className="pointer-events-auto max-w-[360px] rounded-xl bg-white dark:bg-[#0A1628] border border-[#2563EB]/30 dark:border-[#22D3EE]/35 px-3.5 py-2.5 shadow-sm space-y-1.5">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-xs font-semibold text-[#111111] dark:text-slate-100 truncate">
                          {active3DPreview.label}
                        </span>
                        {active3DPreview.metricValue && (
                          <span className="text-xs font-mono tabular-nums font-semibold text-[#2563EB] dark:text-[#22D3EE] shrink-0">
                            {active3DPreview.metricValue}
                          </span>
                        )}
                      </div>
                      {active3DPreview.subtitle && (
                        <div className="text-[11px] text-[#76767C] dark:text-slate-400">
                          {active3DPreview.subtitle}
                        </div>
                      )}
                      {active3DPreview.detail && (
                        <p className="text-[11px] leading-relaxed text-[#4A4A4F] dark:text-slate-300 line-clamp-2">
                          {active3DPreview.detail}
                        </p>
                      )}
                      {selected3DObject && (
                        <div className="pt-1 flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onAskAboutSelected3DObject(selected3DObject)}
                            className="px-2.5 py-1 rounded-lg bg-[#0F213B] dark:bg-[#2563EB] text-white text-[11px] font-medium hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
                          >
                            Explain this
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onDispatchSceneCommand({
                                type: 'zoom_in',
                                targetId: selected3DObject.id,
                              })
                            }
                            className="px-2.5 py-1 rounded-lg bg-[#F7F9FC] dark:bg-[#0F213B] border border-[#EAEAEA] dark:border-[#1E3354] text-[11px] font-medium text-[#111111] dark:text-slate-200 hover:bg-[#EAEAEA] dark:hover:bg-[#173055] transition-colors whitespace-nowrap shrink-0"
                          >
                            Focus closer
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onDispatchSceneCommand({
                                type: 'isolate_object',
                                targetId: selected3DObject.id,
                              })
                            }
                            className="px-2 py-1 rounded-lg bg-[#F7F9FC] dark:bg-[#0F213B] border border-[#EAEAEA] dark:border-[#1E3354] text-[11px] font-medium text-[#111111] dark:text-slate-200 hover:bg-[#EAEAEA] dark:hover:bg-[#173055] transition-colors whitespace-nowrap shrink-0"
                          >
                            Isolate
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onDispatchSceneCommand({
                                type: 'hide_object',
                                targetId: selected3DObject.id,
                              })
                            }
                            className="px-2 py-1 rounded-lg bg-[#F7F9FC] dark:bg-[#0F213B] border border-[#EAEAEA] dark:border-[#1E3354] text-[11px] font-medium text-[#76767C] dark:text-slate-400 hover:text-[#111111] dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
                          >
                            Hide
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelect3DObject(null)}
                            className="px-2 py-1 rounded-lg text-[11px] font-medium text-[#76767C] dark:text-slate-400 hover:text-[#111111] dark:hover:text-slate-100 whitespace-nowrap shrink-0"
                          >
                            Clear
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="hidden lg:flex items-center gap-2 text-[11px] text-[#76767C] dark:text-slate-400">
                      <span>
                        Drag panels to move · Drag 3D model to rotate · Scroll to zoom
                      </span>
                      {activeStatusText && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              faceState === 'listening' || isActiveResearching
                                ? 'text-[#2563EB] dark:text-[#22D3EE] font-medium'
                                : ''
                            }
                          >
                            {activeStatusText}
                          </span>
                        </>
                      )}
                    </div>
                  )}

                  {(isolatedObjectId || hiddenObjectIds.length > 0) && (
                    <div className="pointer-events-auto rounded-xl bg-white dark:bg-[#0A1628] border border-[#2563EB]/35 dark:border-[#22D3EE]/35 px-3 py-1.5 flex items-center gap-2.5 shadow-sm">
                      <span className="text-[11px] font-medium text-[#4A4A4F] dark:text-slate-300 whitespace-nowrap">
                        {isolatedObjectId
                          ? 'Isolated view active'
                          : `${hiddenObjectIds.length} hidden`}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onDispatchSceneCommand({ type: 'show_whole_system' })
                        }
                        className="px-2.5 py-1 rounded-lg bg-[#0F213B] dark:bg-[#2563EB] text-white text-[11px] font-medium hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
                      >
                        Show all
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Collapsible Right Spatial Inspector Drawer (Structured Details, Charts, Flow, Sources) */}
            {inspectorOpen && (
              <aside
                aria-label="Spatial presentation inspector"
                className={`pointer-events-auto w-full shrink-0 max-h-[46vh] lg:max-h-[70vh] overflow-y-auto pr-0.5 space-y-3 ${
                  interaction.visualPresentationStyle === 'compact'
                    ? 'lg:w-[340px] xl:w-[360px]'
                    : interaction.visualPresentationStyle === 'cinematic'
                    ? 'lg:w-[410px] xl:w-[445px]'
                    : 'lg:w-[390px] xl:w-[420px]'
                }`}
              >
                {spacesDrawerOpen && (
                  <div className="rounded-2xl bg-white dark:bg-[#0A1628] border border-[#2563EB]/30 dark:border-[#22D3EE]/35 p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#111111] dark:text-slate-100">
                        Saved Spatial Spaces
                      </span>
                      <button
                        type="button"
                        onClick={() => setSpacesDrawerOpen(false)}
                        className="text-[11px] font-medium text-[#76767C] dark:text-slate-400 hover:text-[#111111] dark:hover:text-slate-100"
                      >
                        Close
                      </button>
                    </div>
                    {savedSpaces.length === 0 ? (
                      <p className="text-xs text-[#76767C] dark:text-slate-400">
                        No saved spaces yet. Click Save above to store this 3D presentation, graph, and simulation state.
                      </p>
                    ) : (
                      <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                        {savedSpaces.map((sp) => (
                          <div
                            key={sp.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-[#EAEAEA] dark:border-[#1E3354] px-3 py-2 hover:border-[#2563EB]/40 transition-colors"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                onOpenSavedSpace?.(sp);
                                setSpacesDrawerOpen(false);
                              }}
                              className="min-w-0 flex-1 text-left"
                            >
                              <div className="text-xs font-medium text-[#111111] dark:text-slate-100 truncate">
                                {sp.title}
                              </div>
                              <div className="text-[11px] text-[#76767C] dark:text-slate-400 truncate">
                                {sp.topic} · {new Date(sp.updatedAt).toLocaleDateString()}
                              </div>
                            </button>
                            {onDeleteSavedSpace && (
                              <button
                                type="button"
                                onClick={() => onDeleteSavedSpace(sp.id)}
                                aria-label={`Delete ${sp.title}`}
                                className="p-1 text-[#76767C] hover:text-red-500 transition-colors shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {activePresentation.dataStatus.notice && (
                  <div className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#0A1628] border border-[#EAEAEA] dark:border-[#1E3354] text-[11px] text-[#76767C] dark:text-slate-400">
                    {activePresentation.dataStatus.notice}
                  </div>
                )}

                {activePresentation.spatialScene?.simulationParameters &&
                  activePresentation.spatialScene.simulationParameters.length > 0 &&
                  (activeView === 'explainer' ||
                    activeView === 'overview' ||
                    activeView === 'knowledge_graph') && (
                    <SpatialSimulationControls
                      title={`${activePresentation.spatialScene.title} Controls`}
                      parameters={activePresentation.spatialScene.simulationParameters}
                      values={simulationValues || {}}
                      onChangeParam={(paramId, value) =>
                        onSimulationParamChange?.(paramId, value)
                      }
                      onResetAll={() => onResetSimulationParams?.()}
                    />
                  )}

                {activeView === 'explainer' && (
                  <>
                    <div className="rounded-xl bg-white dark:bg-[#0A1628] border border-[#EAEAEA] dark:border-[#1E3354] px-3.5 py-2.5 space-y-2">
                      <div className="text-[11px] font-medium text-[#76767C] dark:text-slate-400 truncate">
                        {activePresentation.topic}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onExplainerAction('how_it_works')}
                          className="px-2 py-1 rounded-lg bg-[#F7F9FC] dark:bg-[#0F213B] hover:bg-[#EAEAEA] dark:hover:bg-[#173055] text-[11px] font-medium text-[#111111] dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
                        >
                          How it works
                        </button>
                        <button
                          type="button"
                          onClick={() => onExplainerAction('explain_diagram')}
                          className="px-2 py-1 rounded-lg bg-[#F7F9FC] dark:bg-[#0F213B] hover:bg-[#EAEAEA] dark:hover:bg-[#173055] text-[11px] font-medium text-[#111111] dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
                        >
                          Explain diagram
                        </button>
                        <button
                          type="button"
                          onClick={() => onExplainerAction('example')}
                          className="px-2 py-1 rounded-lg bg-[#F7F9FC] dark:bg-[#0F213B] hover:bg-[#EAEAEA] dark:hover:bg-[#173055] text-[11px] font-medium text-[#111111] dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
                        >
                          Give example
                        </button>
                        <button
                          type="button"
                          onClick={() => onExplainerAction('compare')}
                          className="px-2 py-1 rounded-lg bg-[#F7F9FC] dark:bg-[#0F213B] hover:bg-[#EAEAEA] dark:hover:bg-[#173055] text-[11px] font-medium text-[#111111] dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
                        >
                          Compare
                        </button>
                        <button
                          type="button"
                          onClick={() => onExplainerAction('summarize')}
                          className="px-2 py-1 rounded-lg bg-[#F7F9FC] dark:bg-[#0F213B] hover:bg-[#EAEAEA] dark:hover:bg-[#173055] text-[11px] font-medium text-[#111111] dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
                        >
                          Summarize
                        </button>
                      </div>
                    </div>

                    {hasProcessDiagram && (
                      <VisualProcessCanvas
                        title={`${activePresentation.topic} — Flow`}
                        diagram={activePresentation.diagram}
                        cards={activePresentation.cards}
                        syncedStepIndex={activeProcessStepIndex}
                        reducedMotion={reducedMotion}
                        onStageFocus={(stage) =>
                          onDispatchSceneCommand({
                            type: 'focus_object',
                            targetId: stage.id,
                          })
                        }
                        onExplainStage={(_prompt, stageTitle) =>
                          onExplainerAction('deeper', null, stageTitle)
                        }
                      />
                    )}

                    {activePresentation.chart && (
                      <SpatialDataChart
                        chart={activePresentation.chart}
                        sources={activePresentation.sources}
                        theme={theme}
                        selectedPoint={selectedChartPoint}
                        onSelectPoint={onSelectChartPoint}
                        onExplainPoint={handleExplainChartPoint}
                      />
                    )}

                    {activePresentation.comparison && (
                      <SpatialComparisonView
                        comparison={activePresentation.comparison}
                        onAskComparison={onAskAboutSelection}
                      />
                    )}

                    {laidOutCards.map((card, idx) => renderCardComponent(card, idx))}
                  </>
                )}

                {activeView === 'news' && (
                  <>
                    {newsArticles.length > 0 ? (
                      newsArticles.map((article) => (
                        <InteractiveNewsCard
                          key={article.id}
                          article={article}
                          isSelected={selectedCardId === article.id}
                          isExpanded={expandedCardId === article.id}
                          onSelect={() => onSelectCard(article.id)}
                          onToggleExpand={() => onToggleExpandCard(article.id)}
                          onAskAboutArticle={handleAskArticle}
                        />
                      ))
                    ) : (
                      laidOutCards.map((card, idx) => renderCardComponent(card, idx))
                    )}
                  </>
                )}

                {activeView === 'knowledge_graph' && activePresentation.knowledgeGraph && (
                  <SpatialKnowledgeGraphView
                    graph={activePresentation.knowledgeGraph}
                    sources={activePresentation.sources}
                    selectedEntityId={selectedGraphEntityId}
                    onSelectEntity={(entityId) => {
                      onSelectGraphEntity?.(entityId);
                      onDispatchSceneCommand({
                        type: 'focus_object',
                        targetId: entityId,
                      });
                    }}
                    onFocusIn3D={(entity) => {
                      onSelectGraphEntity?.(entity.id);
                      onDispatchSceneCommand({
                        type: 'focus_object',
                        targetId: entity.id,
                      });
                    }}
                    onInspect3DComponent={(componentId) => {
                      if (activePresentation.availableViews.includes('explainer')) {
                        onSelectView('explainer');
                      } else if (activePresentation.availableViews.includes('diagram')) {
                        onSelectView('diagram');
                      } else if (activePresentation.availableViews.includes('overview')) {
                        onSelectView('overview');
                      }
                      onDispatchSceneCommand({
                        type: 'focus_object',
                        targetId: componentId,
                      });
                    }}
                    onIsolateIn3D={(entityId) =>
                      onDispatchSceneCommand(
                        entityId
                          ? { type: 'isolate_object', targetId: entityId }
                          : { type: 'show_whole_system' }
                      )
                    }
                    onFocusRelationshipIn3D={(fromId, toId) =>
                      onDispatchSceneCommand({
                        type: 'focus_relationship',
                        targetId: fromId,
                        secondaryTargetId: toId,
                      })
                    }
                    onAskPrompt={onAskAboutSelection}
                  />
                )}

                {activeView === 'overview' && (
                  <>
                    {activePresentation.chart && (
                      <SpatialDataChart
                        chart={activePresentation.chart}
                        sources={activePresentation.sources}
                        theme={theme}
                        selectedPoint={selectedChartPoint}
                        onSelectPoint={onSelectChartPoint}
                        onExplainPoint={handleExplainChartPoint}
                      />
                    )}
                    {newsArticles.slice(0, 2).map((article) => (
                      <InteractiveNewsCard
                        key={article.id}
                        article={article}
                        isSelected={selectedCardId === article.id}
                        isExpanded={expandedCardId === article.id}
                        onSelect={() => onSelectCard(article.id)}
                        onToggleExpand={() => onToggleExpandCard(article.id)}
                        onAskAboutArticle={handleAskArticle}
                      />
                    ))}
                    {laidOutCards.map((card, idx) => renderCardComponent(card, idx))}
                    {!activePresentation.chart && activePresentation.comparison && (
                      <SpatialComparisonView
                        comparison={activePresentation.comparison}
                        onAskComparison={onAskAboutSelection}
                      />
                    )}
                  </>
                )}

                {activeView === 'statistics' && (
                  <>
                    {activePresentation.chart && (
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
                      .map((card, idx) => renderCardComponent(card, idx))}
                  </>
                )}

                {activeView === 'comparison' && activePresentation.comparison && (
                  <SpatialComparisonView
                    comparison={activePresentation.comparison}
                    onAskComparison={onAskAboutSelection}
                  />
                )}

                {(activeView === 'timeline' || activeView === 'diagram') && (
                  <SpatialTimelineDiagram
                    mode={activeView}
                    timeline={activePresentation.timeline}
                    diagram={activePresentation.diagram}
                    syncedStepIndex={activeProcessStepIndex}
                    reducedMotion={reducedMotion}
                    onExplainItem={onAskAboutSelection}
                  />
                )}

                {activeView === 'map' && activePresentation.mapPoints && (
                  <SpatialMapView
                    points={activePresentation.mapPoints}
                    theme={theme}
                    onExplainLocation={onAskAboutSelection}
                  />
                )}

                {activeView === 'sources' && (
                  <div className="rounded-2xl bg-white dark:bg-[#0A1628] border border-[#EAEAEA] dark:border-[#1E3354] p-4 sm:p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm sm:text-base font-semibold text-[#111111] dark:text-slate-100">
                        Sources & Verification
                      </h3>
                      <span className="text-[11px] font-medium text-[#76767C] dark:text-slate-400">
                        {activePresentation.dataStatus.mode === 'live-search'
                          ? 'Live Search Grounded'
                          : activePresentation.sourceMode === 'document'
                          ? 'Attached Document'
                          : 'Model Knowledge'}
                      </span>
                    </div>

                    {activePresentation.sources.length === 0 ? (
                      <p className="text-xs leading-relaxed text-[#4A4A4F] dark:text-slate-300">
                        {activePresentation.sourceMode === 'document'
                          ? `Grounded directly in the attached document "${
                              activePresentation.documentName || 'file'
                            }".`
                          : 'No external URLs were attached to this response. Figures without an explicit source citation should be treated as analytical estimates.'}
                      </p>
                    ) : (
                      <ul className="divide-y divide-[#EAEAEA] dark:divide-[#1E3354]">
                        {activePresentation.sources.map((src, idx) => (
                          <li key={idx} className="py-2.5 first:pt-0 last:pb-0">
                            <a
                              href={src.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="group flex items-start justify-between gap-2 text-xs font-medium text-[#111111] dark:text-slate-100 hover:text-[#2563EB] dark:hover:text-[#22D3EE]"
                            >
                              <span className="leading-snug">
                                [{idx + 1}] {src.title}
                              </span>
                              <ArrowUpRight className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#76767C]" />
                            </a>
                            {(src.publisher || src.publishedDate) && (
                              <div className="mt-0.5 text-[11px] text-[#76767C] dark:text-slate-400">
                                {[src.publisher, src.publishedDate]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </div>
                            )}
                            <div className="mt-0.5 text-[11px] text-[#8E8E95] dark:text-slate-500 truncate">
                              {src.url}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </aside>
            )}
          </div>
        </div>
      )}
    </div>
  );
};


