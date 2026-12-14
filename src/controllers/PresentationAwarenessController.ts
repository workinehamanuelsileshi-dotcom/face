import {
  CommunicationState,
  PresentationLayoutType,
  PresentationMode,
  PresentationViewType,
  ResearchPhase,
} from '../types';

export type PresenterTargetType =
  | 'companion_none'
  | 'news_card'
  | 'chart'
  | 'comparison_left'
  | 'comparison_right'
  | 'research_finding'
  | 'supporting_evidence';

export type RobotBehaviorContext =
  | 'neutral'
  | 'greeting'
  | 'listening'
  | 'thinking'
  | 'explaining'
  | 'presenting_research'
  | 'comparing'
  | 'emphasizing';

export interface PresentationCue {
  target: PresenterTargetType;
  side: 'left' | 'right' | 'center';
  gestureStyle:
    | 'neutral'
    | 'open_palm'
    | 'data_indicate'
    | 'compare_split'
    | 'emphasize'
    | 'greeting'
    | 'thinking';
  behaviorContext: RobotBehaviorContext;
  emphasisDetected: boolean;
  cueNonce: number;
  glanceSide: 'left' | 'right' | 'center';
}

export interface PresentationAwarenessInput {
  mode: PresentationMode;
  faceState: CommunicationState;
  researchPhase?: ResearchPhase;
  layoutType: PresentationLayoutType | null;
  activeView: PresentationViewType;
  presenterPosture: 'neutral' | 'presenting' | 'listening' | 'paused';
  presenterGazeBias: { x: number; y: number };
  selectedCardId: string | null;
  hasSelectedChartPoint: boolean;
  activeSentenceIndex?: number;
  spokenText: string;
}

const GREETING_CUE_RE =
  /\b(hello|hi\b|hey\b|welcome|good\s+(morning|afternoon|evening)|nice to meet|glad you asked|here to help)\b/i;

const EMPHASIS_CUE_RE =
  /\b(most importantly|key takeaway|crucial|critical|the core reason|the reason|in summary|bottom line|notice that|this means|specifically|for example|first,|second,|third,|finally)\b/i;

const COMPARE_CUE_RE =
  /\b(compare|versus|vs\.?|on the other hand|whereas|while|difference between|in contrast)\b/i;

function extractActiveSentence(spokenText: string, sentenceIndex?: number): string {
  const cleaned = spokenText.trim();
  if (!cleaned) return '';
  const parts = cleaned
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 0) return cleaned;
  if (typeof sentenceIndex === 'number' && sentenceIndex >= 0) {
    return parts[Math.min(sentenceIndex, parts.length - 1)] || cleaned;
  }
  return parts[parts.length - 1] || cleaned;
}

/**
 * Understands what the robot is presenting on screen (News, Charts, Comparisons,
 * Explainer steps, Research cards) and translates active spoken phrasing + selected
 * visual elements into structured, non-random presenter cues.
 */
export class PresentationAwarenessController {
  private lastKey = '';
  private cueNonce = 0;

  resolve(input: PresentationAwarenessInput): PresentationCue {
    const {
      mode,
      faceState,
      researchPhase = 'idle',
      layoutType,
      activeView,
      presenterPosture,
      presenterGazeBias,
      selectedCardId,
      hasSelectedChartPoint,
      activeSentenceIndex,
      spokenText,
    } = input;

    if (
      presenterPosture === 'paused' ||
      presenterPosture === 'listening' ||
      faceState === 'listening'
    ) {
      return {
        target: 'companion_none',
        side: 'center',
        gestureStyle: 'neutral',
        behaviorContext: 'listening',
        emphasisDetected: false,
        cueNonce: this.cueNonce,
        glanceSide: 'center',
      };
    }

    if (faceState === 'thinking' && mode === 'companion' && researchPhase === 'idle') {
      return {
        target: 'companion_none',
        side: 'center',
        gestureStyle: 'thinking',
        behaviorContext: 'thinking',
        emphasisDetected: false,
        cueNonce: this.cueNonce,
        glanceSide: 'center',
      };
    }

    const activeSentence = extractActiveSentence(spokenText, activeSentenceIndex);
    const lowerSentence = activeSentence.toLowerCase();
    const lowerFull = spokenText.toLowerCase();

    // Companion Mode: calm direct presence, with brief greeting wave only when actively greeting
    if (mode !== 'intelligence') {
      const isGreetingSpeech =
        faceState === 'speaking' &&
        GREETING_CUE_RE.test(lowerSentence || lowerFull) &&
        spokenText.length < 160;
      const isEmphasisCompanion =
        faceState === 'speaking' && EMPHASIS_CUE_RE.test(lowerSentence);

      if (isGreetingSpeech) {
        const key = `companion_greeting:${Math.floor(spokenText.length / 80)}`;
        if (key !== this.lastKey) {
          this.lastKey = key;
          this.cueNonce++;
        }
        return {
          target: 'companion_none',
          side: 'right',
          gestureStyle: 'greeting',
          behaviorContext: 'greeting',
          emphasisDetected: false,
          cueNonce: this.cueNonce,
          glanceSide: 'center',
        };
      }

      if (isEmphasisCompanion) {
        const key = `companion_emph:${activeSentenceIndex ?? Math.floor(spokenText.length / 80)}`;
        if (key !== this.lastKey) {
          this.lastKey = key;
          this.cueNonce++;
        }
        return {
          target: 'companion_none',
          side: 'center',
          gestureStyle: 'emphasize',
          behaviorContext: 'emphasizing',
          emphasisDetected: true,
          cueNonce: this.cueNonce,
          glanceSide: 'center',
        };
      }

      return {
        target: 'companion_none',
        side: 'center',
        gestureStyle: 'neutral',
        behaviorContext: faceState === 'speaking' ? 'explaining' : 'neutral',
        emphasisDetected: false,
        cueNonce: this.cueNonce,
        glanceSide: 'center',
      };
    }

    let target: PresenterTargetType = 'research_finding';
    let side: 'left' | 'right' | 'center' = 'right';
    let gestureStyle: PresentationCue['gestureStyle'] = 'open_palm';
    let behaviorContext: RobotBehaviorContext =
      layoutType === 'explainer' || activeView === 'explainer'
        ? 'explaining'
        : 'presenting_research';

    if (presenterGazeBias.x < -1.2) {
      side = 'left';
    } else if (presenterGazeBias.x > 1.2) {
      side = 'right';
    }

    const emphasisDetected =
      faceState === 'speaking' && EMPHASIS_CUE_RE.test(lowerSentence);

    // Speech-cue semantic overrides while actively presenting
    if (
      hasSelectedChartPoint ||
      activeView === 'statistics' ||
      layoutType === 'data' ||
      /\b(chart|data|trend|percent|growth|figure|metric|increase|decline)\b/.test(
        lowerSentence
      )
    ) {
      target = 'chart';
      side = 'right';
      gestureStyle = 'data_indicate';
      behaviorContext = emphasisDetected ? 'emphasizing' : 'presenting_research';
    } else if (
      activeView === 'comparison' ||
      layoutType === 'comparison' ||
      COMPARE_CUE_RE.test(lowerSentence)
    ) {
      if (/\b(second|alternative|versus|while|compared to|other|right)\b/.test(lowerSentence)) {
        target = 'comparison_right';
        side = 'right';
      } else if (/\b(first|leading|left|one side)\b/.test(lowerSentence)) {
        target = 'comparison_left';
        side = 'left';
      } else {
        target = 'comparison_right';
        side = 'right';
      }
      gestureStyle = 'compare_split';
      behaviorContext = 'comparing';
    } else if (activeView === 'news' || layoutType === 'news') {
      target = 'news_card';
      side = presenterGazeBias.x < -1.2 ? 'left' : 'right';
      gestureStyle = emphasisDetected ? 'emphasize' : 'open_palm';
      behaviorContext = emphasisDetected ? 'emphasizing' : 'presenting_research';
    } else if (
      activeView === 'sources' ||
      /\b(source|report|evidence|according to|published)\b/.test(lowerSentence)
    ) {
      target = 'supporting_evidence';
      side = 'right';
      gestureStyle = 'open_palm';
      behaviorContext = 'presenting_research';
    } else if (emphasisDetected) {
      gestureStyle = 'emphasize';
      behaviorContext = 'emphasizing';
    } else if (selectedCardId && presenterGazeBias.x < -1.2) {
      target = 'research_finding';
      side = 'left';
      gestureStyle = 'open_palm';
    }

    // Trigger crisp gesture & brief glance beat on real sentence/focus transitions
    const sentenceBucket =
      typeof activeSentenceIndex === 'number'
        ? `s:${activeSentenceIndex}`
        : `len:${Math.floor(spokenText.length / 72)}`;
    const cueBucket = `${target}:${side}:${activeView}:${selectedCardId || ''}:${behaviorContext}:${sentenceBucket}`;
    if (cueBucket !== this.lastKey) {
      this.lastKey = cueBucket;
      this.cueNonce++;
    }

    return {
      target,
      side,
      gestureStyle,
      behaviorContext,
      emphasisDetected,
      cueNonce: this.cueNonce,
      glanceSide: faceState === 'speaking' || Boolean(selectedCardId) ? side : 'center',
    };
  }
}
