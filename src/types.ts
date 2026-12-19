export type CommunicationState =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'understanding'
  | 'speaking';

export type FaceState = CommunicationState;

export type InteractionState = CommunicationState;

export type InteractionEventType =
  | 'USER_STARTS_VOICE'
  | 'USER_SUBMITS_MESSAGE'
  | 'AI_UNDERSTOOD'
  | 'AI_STARTS_RESPONSE'
  | 'AI_FINISHES_RESPONSE'
  | 'USER_INTERRUPTS'
  | 'REQUEST_FAILURE'
  | 'RECOVER_IDLE';

export type Theme = 'light' | 'dark';

export type AIVoiceName = 'Kore' | 'Zephyr' | 'Puck' | 'Charon' | 'Fenrir';

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}

export interface PersonalityPreferences {
  humor: number;          // 0..100
  playfulness: number;    // 0..100
  energy: number;         // 0..100
  warmth: number;         // 0..100
  expressiveness: number; // 0..100
  formality: number;      // 0..100 (0 = casual/everyday, 100 = poised/formal)
}

export interface ExpressionAnimationPreferences {
  facialIntensity: number;          // 0..100
  animationIntensity: number;       // 0..100
  reactionFrequency: number;        // 0..100
  idleIntensity: number;            // 0..100
  presenterGestureIntensity: number;// 0..100
}

export interface InteractionPreferences {
  defaultMode: 'companion' | 'intelligence';
  autoModeSwitch: boolean;
  autoVisualExplain: boolean;
  presenterGesturesEnabled: boolean;
  visualPresentationStyle: 'balanced' | 'cinematic' | 'compact';
}

export interface Settings {
  characterId: CharacterProfileId;
  voiceSpeed: number;
  voiceVolume: number;
  voiceExpressiveness: number; // 0..100
  autoListen: boolean;
  aiVoiceName: AIVoiceName;
  voiceOutputEnabled: boolean;
  personality: PersonalityPreferences;
  expressionAnimation: ExpressionAnimationPreferences;
  interaction: InteractionPreferences;
}

export type CompanionEmotion =
  | 'neutral'
  | 'calm'
  | 'happy'
  | 'laughing'
  | 'amused'
  | 'playful'
  | 'excited'
  | 'surprised'
  | 'shocked'
  | 'curious'
  | 'thinking'
  | 'confused'
  | 'concerned'
  | 'sad'
  | 'crying'
  | 'angry'
  | 'sleepy'
  | 'embarrassed'
  | 'focused'
  | 'listening'
  | 'speaking';

export type CompanionDeliveryTone =
  | 'warm'
  | 'playful'
  | 'curious'
  | 'amused'
  | 'excited'
  | 'surprised'
  | 'thoughtful'
  | 'concerned'
  | 'focused'
  | 'explaining'
  | 'casual'
  | 'witty';

export interface ExpressionBlend {
  primary: CompanionEmotion;
  secondary?: CompanionEmotion | null;
  secondaryWeight?: number; // 0..0.5
  intensity?: number;       // 0.35..1.15
  deliveryTone?: CompanionDeliveryTone;
}

export type CharacterProfileId = 'face-ai-default';

export type CharacterSpeakingContext =
  | 'casual'
  | 'explaining'
  | 'excited'
  | 'humor'
  | 'playful'
  | 'serious'
  | 'question';

export interface CharacterVoiceProsodyRule {
  rateMult: number;
  pitchOffset: number;
  styleHint: string;
}

export interface CharacterVoiceConfig {
  voiceName: AIVoiceName;
  gender: 'female' | 'male';
  displayName: string;
  fallbackVoiceHints: string[];
  avoidedGenderHints: string[];
  baseRate: number;
  basePitch: number;
  modeProsody: Record<CharacterSpeakingContext, CharacterVoiceProsodyRule>;
}

export interface CharacterExpressionConfig {
  expressivenessScale: number;
  neutralSmileBias: number;
  blinkRangeMs: [number, number];
}

export interface CharacterAnimationConfig {
  headFollowIntensity: number;
  gestureEnergy: number;
  postureLeanScale: number;
}

export interface CharacterPersonalityConfig {
  identityName: string;
  tagline: string;
  coreTraits: string[];
  humorStyle: string;
  neverClaimHumanFeelings: boolean;
}

export interface CharacterInteractionConfig {
  companionSummary: string;
  explainerSummary: string;
  supportsDirectEyeLock: boolean;
}

export interface CharacterProfile {
  id: CharacterProfileId;
  label: string;
  implemented: boolean;
  voice: CharacterVoiceConfig;
  expression: CharacterExpressionConfig;
  animation: CharacterAnimationConfig;
  personality: CharacterPersonalityConfig;
  interactionStyle: CharacterInteractionConfig;
  defaultPreferences: {
    personality: PersonalityPreferences;
    expressionAnimation: ExpressionAnimationPreferences;
  };
}

export interface CompanionPersonalityContext {
  characterId?: CharacterProfileId;
  personalityPreferences?: PersonalityPreferences;
  userMoodHint:
    | 'playful'
    | 'serious'
    | 'frustrated'
    | 'excited'
    | 'confused'
    | 'curious'
    | 'neutral';
  humorAppropriate: boolean;
  recentOpeners: string[];
  recentJokeIds: string[];
  recentTopics: string[];
  recentEmotions?: CompanionEmotion[];
  lastTurnHadQuestion?: boolean;
  isGreetingTurn?: boolean;
  turnCount: number;
}

// ============================================================================
// Adaptive Interaction, 3D Robot & Spatial Presentation Types
// ============================================================================

export type PresentationMode = 'companion' | 'intelligence';

export type PresentationLayoutType =
  | 'news'
  | 'research'
  | 'data'
  | 'comparison'
  | 'explainer';

export type PresentationViewType =
  | 'overview'
  | 'explainer'
  | 'knowledge_graph'
  | 'news'
  | 'statistics'
  | 'comparison'
  | 'timeline'
  | 'diagram'
  | 'map'
  | 'sources';

export type SpatialCommunicationMethod =
  | 'conversation'
  | 'info_cards'
  | 'interactive_diagram'
  | 'knowledge_graph'
  | '3d_model'
  | 'data_visualization'
  | 'simulation'
  | 'guided_presentation'
  | 'step_demonstration';

export type SpatialTemplateId =
  | 'electric_vehicle'
  | 'solar_system_gravity'
  | 'pendulum_mechanics'
  | 'wave_interference'
  | 'harmonic_surface'
  | 'neural_pipeline'
  | 'molecular_helix'
  | 'strategy_equilibrium'
  | 'timeline_chain'
  | 'concept_cluster';

export type SpatialPresentationStage =
  | 'idle'
  | 'scene_intro'
  | 'object_intro'
  | 'guided_explanation'
  | 'relationship_demo'
  | 'focused_exploration'
  | 'conclusion';

export type ExplanationDepth = 'quick' | 'standard' | 'deep';

export type ExplanationCardKind =
  | 'concept'
  | 'process'
  | 'data'
  | 'comparison'
  | 'timeline'
  | 'evidence'
  | 'example'
  | 'insight';

export type ExplanationSectionType =
  | 'context'
  | 'overview'
  | 'how_it_works'
  | 'mechanisms'
  | 'key_points'
  | 'visual_breakdown'
  | 'examples'
  | 'deeper_insights'
  | 'evidence'
  | 'conclusion';

export type ExplainerActionType =
  | 'activate'
  | 'deeper'
  | 'simpler'
  | 'example'
  | 'how_it_works'
  | 'compare'
  | 'explain_diagram'
  | 'summarize'
  | 'resume';

export type CardSemanticCategory =
  | 'research'
  | 'data'
  | 'concept'
  | 'comparison'
  | 'summary'
  | 'source';

export interface ExplanationProcessStage {
  id: string;
  stepNumber: number;
  title: string;
  detail: string;
  role?: string;
  inputs?: string;
  outputs?: string;
  connectsTo?: string[];
}

export interface AttachmentPayload {
  name: string;
  kind: 'text' | 'image';
  mimeType: string;
  textContent?: string;
  dataBase64?: string;
  sizeBytes?: number;
}

export type FactVerificationStatus = 'verified' | 'estimate' | 'unavailable';

export interface PresentationSource {
  title: string;
  url: string;
  publisher?: string;
  publishedDate?: string;
}

export interface NewsArticleItem {
  id: string;
  headline: string;
  publisher: string;
  publishedDate?: string;
  url?: string;
  imageUrl?: string;
  summary: string;
  confirmedFacts: string[];
  analysisPoints?: string[];
  uncertaintyNote?: string;
  relatedDevelopments?: string[];
}

export interface PresentationMetric {
  label: string;
  value: string;
  unit?: string;
  delta?: string;
  status: FactVerificationStatus;
  sourceIndex?: number;
  note?: string;
}

export interface ChartSeriesPoint {
  id: string;
  label: string;
  value: number;
  formattedValue?: string;
  unit?: string;
  group?: string;
  note?: string;
  status: FactVerificationStatus;
  sourceIndex?: number;
}

export interface PresentationChart {
  id: string;
  title: string;
  subtitle?: string;
  kind: 'bar' | 'line' | 'comparison_bar';
  yAxisLabel?: string;
  data: ChartSeriesPoint[];
  takeaway?: string;
}

export interface ComparisonRow {
  attribute: string;
  values: string[];
  winnerIndex?: number;
  status?: FactVerificationStatus;
}

export interface PresentationComparison {
  id: string;
  title: string;
  columns: string[];
  rows: ComparisonRow[];
  summary?: string;
}

export interface TimelineItem {
  id: string;
  dateOrStep: string;
  title: string;
  detail: string;
  status?: FactVerificationStatus;
}

export interface DiagramNode {
  id: string;
  label: string;
  role: string;
  detail?: string;
  connectsTo?: string[];
  inputs?: string;
  outputs?: string;
}

export interface MapRegionPoint {
  id: string;
  name: string;
  region: string;
  lat: number;
  lng: number;
  metricLabel?: string;
  detail: string;
  sourceUrl?: string;
}

export type SpatialSlot = 'left' | 'right' | 'top-left' | 'top-right' | 'bottom';

export interface PresentationCard {
  id: string;
  title: string;
  subtitle?: string;
  summary: string;
  details?: string[];
  kind:
    | 'insight'
    | 'statistics'
    | 'comparison'
    | 'timeline'
    | 'diagram'
    | 'map'
    | 'conclusion'
    | 'sources'
    | 'concept'
    | 'process'
    | 'evidence'
    | 'example';
  cardCategory?: CardSemanticCategory;
  explanationKind?: ExplanationCardKind;
  sectionType?: ExplanationSectionType;
  keyPoints?: string[];
  mechanismNote?: string;
  deeperInsights?: string[];
  exampleText?: string;
  processStages?: ExplanationProcessStage[];
  connectsToCardIds?: string[];
  speechSectionIndex?: number;
  uncertaintyNote?: string;
  verification: FactVerificationStatus;
  metrics?: PresentationMetric[];
  sourceIndices?: number[];
  spatialSlot?: SpatialSlot;
}

export interface PresentationDataStatus {
  mode: 'live-search' | 'model-knowledge' | 'unavailable';
  notice?: string;
  retrievedAt: number;
}

export interface SpatialSimulationParameter {
  id: string;
  label: string;
  unit?: string;
  min: number;
  max: number;
  step: number;
  value: number;
  defaultValue: number;
  affectsComponentIds?: string[];
}

export interface SpatialComponentSpec {
  id: string;
  name: string;
  role: string;
  description: string;
  partKey: string;
  category?: string;
  metrics?: Array<{ label: string; value: string }>;
  connectsTo?: string[];
}

export interface SpatialKnowledgeEntity {
  id: string;
  name: string;
  description: string;
  category: string;
  attributes?: Array<{ label: string; value: string }>;
  evidence?: string;
  relatedIds?: string[];
  associatedObjectId?: string;
  sourceIndices?: number[];
}

export interface SpatialKnowledgeRelation {
  id: string;
  fromId: string;
  toId: string;
  label: string;
  strength?: number;
  mechanism?: string;
}

export interface SpatialKnowledgeGraphData {
  title?: string;
  summary?: string;
  entities: SpatialKnowledgeEntity[];
  relations: SpatialKnowledgeRelation[];
}

export interface SpatialSceneBlueprint {
  communicationMethod: SpatialCommunicationMethod;
  templateId: SpatialTemplateId;
  domain: ExplainerSubjectDomain;
  title: string;
  subtitle?: string;
  components: SpatialComponentSpec[];
  flows?: Array<{
    id: string;
    fromId: string;
    toId: string;
    label: string;
    intensity?: number;
  }>;
  simulationParameters?: SpatialSimulationParameter[];
}

export interface PresentationPayload {
  id: string;
  title: string;
  topic: string;
  summary: string;
  layoutType?: PresentationLayoutType;
  communicationMethod?: SpatialCommunicationMethod;
  activeView: PresentationViewType;
  availableViews: PresentationViewType[];
  explanationDepth?: ExplanationDepth;
  explainerSections?: ExplanationSectionType[];
  sourceMode?: 'research' | 'document' | 'concept';
  documentName?: string;
  news?: NewsArticleItem[];
  cards: PresentationCard[];
  chart?: PresentationChart | null;
  comparison?: PresentationComparison | null;
  timeline?: TimelineItem[];
  diagram?: DiagramNode[];
  mapPoints?: MapRegionPoint[];
  spatialScene?: SpatialSceneBlueprint | null;
  knowledgeGraph?: SpatialKnowledgeGraphData | null;
  sources: PresentationSource[];
  dataStatus: PresentationDataStatus;
  focusCardId?: string;
  savedSpaceId?: string;
}

export interface SavedSpatialSceneState {
  selectedCardId?: string | null;
  selected3DObjectId?: string | null;
  selected3DObjectKind?: SpatialObjectKind | null;
  selected3DObjectLabel?: string | null;
  selectedGraphEntityId?: string | null;
  exploded?: boolean;
  isolatedObjectId?: string | null;
  hiddenObjectIds?: string[];
  explanationDepth?: ExplanationDepth;
  explainerModeEnabled?: boolean;
  cameraPreset?: CameraShotPreset;
}

export interface SavedSpatialSpace {
  id: string;
  userId: string;
  title: string;
  topic: string;
  summary: string;
  presentation: PresentationPayload;
  activeView: PresentationViewType;
  simulationValues?: Record<string, number>;
  sceneState?: SavedSpatialSceneState;
  conversationExcerpt?: Array<{ role: 'user' | 'assistant'; content: string }>;
  createdAt: number;
  updatedAt: number;
}

export type AdaptiveCommandType =
  | 'conversation'
  | 'intelligence_request'
  | 'explain_visual'
  | 'switch_view'
  | 'depth_adjust'
  | 'show_sources'
  | 'dismiss_presentation'
  | 'subject_change';

export interface IntentClassificationResult {
  recommendedMode: PresentationMode;
  commandType: AdaptiveCommandType;
  requestedView?: PresentationViewType;
  preferredLayout?: PresentationLayoutType;
  depthDirection?: 'deeper' | 'simpler';
  requestedDepth?: ExplanationDepth;
  isExplainerRequest?: boolean;
  explainerAction?: ExplainerActionType;
  referencedCardId?: string;
  requiresRealWorldResearch: boolean;
  confidence: number;
  reason: string;
}

export interface PresentationContextSnapshot {
  currentMode: PresentationMode;
  activeView: PresentationViewType;
  presentationTitle?: string;
  presentationTopic?: string;
  explainerActive?: boolean;
  explanationDepth?: ExplanationDepth;
  activeSectionIndex?: number;
  documentName?: string | null;
  selectedCardId?: string | null;
  selectedCardTitle?: string | null;
  selectedChartPoint?: ChartSeriesPoint | null;
  cardsSummary?: Array<{ id: string; title: string; kind: string }>;
  availableViews?: PresentationViewType[];
}

// ============================================================================
// Cinematic Research Laboratory & Choreography Types
// ============================================================================

export type ResearchPhase =
  | 'idle'
  | 'understanding'
  | 'investigation'
  | 'analysis'
  | 'presentation'
  | 'followup';

export type CameraShotPreset =
  | 'closeup'
  | 'medium_transition'
  | 'wide_presenter'
  | 'focus_left'
  | 'focus_right'
  | 'focus_chart'
  | 'focus_object'
  | 'detailed_inspection'
  | 'user_priority';

export type SpatialAnchorKind =
  | 'card'
  | 'news'
  | 'chart'
  | 'comparison'
  | 'timeline'
  | 'diagram'
  | 'source';

export interface SpatialAnchorTarget {
  id: string;
  slotIndex: number;
  side: 'left' | 'right' | 'center';
  kind: SpatialAnchorKind;
  cardCategory?: CardSemanticCategory;
  title: string;
  subtitle?: string;
  summarySnippet?: string;
  bulletLines?: string[];
  metricItems?: Array<{ label: string; value: string; delta?: string }>;
  comparisonPair?: [string, string];
  metricBadge?: string;
  sourceLabel?: string;
  status: FactVerificationStatus;
  connectedToId?: string;
}

export interface PresentationFocusTarget {
  id: string | null;
  side: 'left' | 'right' | 'center';
  kind: SpatialAnchorKind | 'none';
  cameraPreset: CameraShotPreset;
  highlightIndex: number;
  gestureIntent:
    | 'relaxed'
    | 'summon'
    | 'examine'
    | 'connect'
    | 'point'
    | 'open_present';
}

export interface ResearchProgressSnapshot {
  phase: ResearchPhase;
  presentationStage?: SpatialPresentationStage;
  stepLabel: string;
  discoveredSources: PresentationSource[];
  groundingMode: string;
  activeAnchorId: string | null;
  phaseStartedAt: number;
  connectionPairs: Array<[string, string]>;
}

// ============================================================================
// True 3D Interactive Scene, Explainer Geometry & Manipulation Types
// ============================================================================

export type ExplainerSubjectDomain =
  | 'physics'
  | 'math'
  | 'business'
  | 'technology'
  | 'biology'
  | 'research'
  | 'general';

export type SpatialObjectKind =
  | 'panel'
  | 'chart_3d'
  | 'chart_bar'
  | 'diagram_3d'
  | 'diagram_node'
  | 'explainer_model'
  | 'explainer_part'
  | 'graph_3d'
  | 'graph_node'
  | 'news_panel'
  | 'comparison_3d';

export type RenderQualityMode = 'auto' | 'high' | 'eco';

export interface SpatialSelectionInfo {
  id: string;
  kind: SpatialObjectKind;
  label: string;
  subtitle?: string;
  detail?: string;
  metricValue?: string;
  parentObjectId?: string;
  associatedComponentId?: string;
  compareTargetId?: string | null;
  worldPosition?: [number, number, number];
}

export interface SpatialSceneCommand {
  nonce: number;
  type:
    | 'zoom_in'
    | 'zoom_out'
    | 'rotate_model'
    | 'focus_object'
    | 'compare_objects'
    | 'expand_object'
    | 'collapse_object'
    | 'isolate_object'
    | 'hide_object'
    | 'show_whole_system'
    | 'focus_relationship'
    | 'set_simulation_param'
    | 'restore_scene_state'
    | 'reset_view';
  targetId?: string;
  secondaryTargetId?: string;
  deltaYaw?: number;
  deltaPitch?: number;
  simulationParamId?: string;
  simulationParamValue?: number;
  sceneState?: SavedSpatialSceneState;
}


