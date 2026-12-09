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

export interface Settings {
  voiceSpeed: number;
  voiceVolume: number;
  autoListen: boolean;
  aiVoiceName: AIVoiceName;
  voiceOutputEnabled: boolean;
}

// ============================================================================
// Adaptive Interaction & Spatial Presentation Types
// ============================================================================

export type PresentationMode = 'companion' | 'intelligence';

export type PresentationViewType =
  | 'overview'
  | 'statistics'
  | 'comparison'
  | 'timeline'
  | 'diagram'
  | 'map'
  | 'sources';

export type FactVerificationStatus = 'verified' | 'estimate' | 'unavailable';

export interface PresentationSource {
  title: string;
  url: string;
  publisher?: string;
  publishedDate?: string;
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
    | 'sources';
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

export interface PresentationPayload {
  id: string;
  title: string;
  topic: string;
  summary: string;
  activeView: PresentationViewType;
  availableViews: PresentationViewType[];
  cards: PresentationCard[];
  chart?: PresentationChart | null;
  comparison?: PresentationComparison | null;
  timeline?: TimelineItem[];
  diagram?: DiagramNode[];
  mapPoints?: MapRegionPoint[];
  sources: PresentationSource[];
  dataStatus: PresentationDataStatus;
  focusCardId?: string;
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
  depthDirection?: 'deeper' | 'simpler';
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
  selectedCardId?: string | null;
  selectedCardTitle?: string | null;
  selectedChartPoint?: ChartSeriesPoint | null;
  cardsSummary?: Array<{ id: string; title: string; kind: string }>;
  availableViews?: PresentationViewType[];
}
