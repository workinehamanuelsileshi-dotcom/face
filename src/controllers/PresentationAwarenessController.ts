import {
  CommunicationState,
  PresentationLayoutType,
  PresentationMode,
  PresentationViewType,
  ResearchPhase,
} from '../types';
import { BodyGestureId } from './BodyGestureLibrary';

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
  recommendedGesture: BodyGestureId | null;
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
  lastUserMessage?: string;
}

const GREETING_CUE_RE =
  /\b(hello|hi\b|hey\b|good\s+(morning|afternoon|evening)|nice to meet|welcome back)\b/i;

const FAREWELL_CUE_RE =
  /\b(goodbye|bye\b|see you (?:later|soon|around|tomorrow)|take care|farewell|catch you later|talk soon|good night)\b/i;

const WELCOME_CUE_RE =
  /\b(welcome|glad you asked|here to help|let's explore|let me walk you through)\b/i;

const EMPHASIS_CUE_RE =
  /\b(most importantly|key takeaway|crucial|critical|the core reason|the reason|bottom line|notice that|this means|specifically|for example|first,|second,|third,)\b/i;

const NUMBER_CUE_RE =
  /(\b\d+(?:\.\d+)?\s*(?:%|percent|million|billion|trillion|times|x)\b|\$\s*\d+)/i;

const CONCLUSION_CUE_RE =
  /\b(in conclusion|to summarize|to sum up|overall|all in all|ultimately|in summary)\b/i;

const COMPARE_CUE_RE =
  /\b(compare|versus|vs\.?|on the other hand|whereas|while|difference between|in contrast)\b/i;

const QUESTION_CUE_RE =
  /(\?$|^\s*(what|why|how|would you|do you|should we|want me to)\b)/i;

const REASSURE_CUE_RE =
  /\b(don't worry|it's okay|totally fine|understandable|happy to help|no rush|take your time|i'm sorry|that sounds tough|that sounds frustrating|i hear you|step by step|untangle)\b/i;

const FRUSTRATION_USER_RE =
  /\b(frustrat(?:ed|ing|ion)|annoy(?:ed|ing)|fed up|nothing works|not working|doesn'?t work|keeps? failing|stuck on this|stressed|overwhelmed|tired of|broken again)\b/i;

const EXCITED_USER_RE =
  /\b(got the job|engaged|pregnant|promoted|passed|graduated|won|accepted|launched|great news|best news|awesome news|finally did it|so excited)\b/i;

const CELEBRATE_CUE_RE =
  /\b(congratulations|congrats|great news|awesome|fantastic|amazing|exciting|well done|celebrate|that'?s huge|well deserved)\b/i;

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
 * Explainer steps, Research cards) and translates active spoken phrasing + user prompt +
 * selected visual elements into structured, non-random gestures & presenter cues.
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
      lastUserMessage = '',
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
        recommendedGesture: 'listen_attentive',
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
        recommendedGesture: 'thoughtful_head',
        emphasisDetected: false,
        cueNonce: this.cueNonce,
        glanceSide: 'center',
      };
    }

    const activeSentence = extractActiveSentence(spokenText, activeSentenceIndex);
    const lowerSentence = activeSentence.toLowerCase();
    const lowerFull = spokenText.toLowerCase();
    const lowerUser = lastUserMessage.trim().toLowerCase();

    const userIsFrustrated = FRUSTRATION_USER_RE.test(lowerUser);
    const userSharedExcitingNews = !userIsFrustrated && EXCITED_USER_RE.test(lowerUser);
    const isFarewell =
      faceState === 'speaking' &&
      (FAREWELL_CUE_RE.test(lowerSentence) ||
        (spokenText.length < 180 && FAREWELL_CUE_RE.test(lowerUser)));
    const isGreetingSpeech =
      faceState === 'speaking' &&
      !isFarewell &&
      !userIsFrustrated &&
      spokenText.length < 180 &&
      (GREETING_CUE_RE.test(lowerSentence || lowerFull) ||
        (GREETING_CUE_RE.test(lowerUser) &&
          (activeSentenceIndex === undefined || activeSentenceIndex <= 0)));
    const isWelcomeSpeech =
      faceState === 'speaking' &&
      !isFarewell &&
      !isGreetingSpeech &&
      !userIsFrustrated &&
      WELCOME_CUE_RE.test(lowerSentence);

    // Companion Mode: calm direct presence + semantic friendly/conversational/emotional gestures
    if (mode !== 'intelligence') {
      let companionStyle: PresentationCue['gestureStyle'] = 'neutral';
      let companionContext: RobotBehaviorContext =
        faceState === 'speaking' ? 'explaining' : 'neutral';
      let recommendedGesture: BodyGestureId | null = null;
      let emphasisDetected = false;

      if (isFarewell) {
        companionStyle = 'greeting';
        companionContext = 'greeting';
        recommendedGesture = 'wave_goodbye';
      } else if (isGreetingSpeech) {
        companionStyle = 'greeting';
        companionContext = 'greeting';
        recommendedGesture = 'wave_hello';
      } else if (isWelcomeSpeech) {
        companionStyle = 'open_palm';
        companionContext = 'greeting';
        recommendedGesture = 'welcome_arm';
      } else if (faceState === 'speaking') {
        if (userIsFrustrated || REASSURE_CUE_RE.test(lowerSentence)) {
          companionStyle = 'open_palm';
          companionContext = 'explaining';
          recommendedGesture = 'reassuring_open_hand';
        } else if (userSharedExcitingNews || CELEBRATE_CUE_RE.test(lowerSentence)) {
          companionStyle = 'emphasize';
          companionContext = 'emphasizing';
          recommendedGesture =
            (activeSentenceIndex ?? 0) % 2 === 0 ? 'excited_bounce' : 'subtle_celebrate';
          emphasisDetected = true;
        } else if (CONCLUSION_CUE_RE.test(lowerSentence)) {
          companionStyle = 'emphasize';
          companionContext = 'emphasizing';
          recommendedGesture = 'conclude_both_hands';
          emphasisDetected = true;
        } else if (COMPARE_CUE_RE.test(lowerSentence)) {
          companionStyle = 'compare_split';
          companionContext = 'comparing';
          recommendedGesture = 'compare_alternating';
        } else if (QUESTION_CUE_RE.test(activeSentence)) {
          companionStyle = 'open_palm';
          companionContext = 'explaining';
          recommendedGesture = 'question_head_tilt';
        } else if (
          EMPHASIS_CUE_RE.test(lowerSentence) ||
          NUMBER_CUE_RE.test(lowerSentence)
        ) {
          companionStyle = 'emphasize';
          companionContext = 'emphasizing';
          recommendedGesture = NUMBER_CUE_RE.test(lowerSentence)
            ? 'one_hand_emphasis'
            : 'both_hands_explain';
          emphasisDetected = true;
        } else if (activeSentence.length > 22) {
          companionStyle = 'open_palm';
          companionContext = 'explaining';
          const cycle = (activeSentenceIndex ?? Math.floor(spokenText.length / 64)) % 3;
          recommendedGesture =
            cycle === 1
              ? 'both_hands_explain'
              : cycle === 2
              ? 'one_hand_emphasis'
              : 'open_palm_explain';
        }
      }

      const keyBucket = `comp:${companionStyle}:${recommendedGesture || 'none'}:${activeSentenceIndex ?? Math.floor(spokenText.length / 72)}`;
      if (recommendedGesture && keyBucket !== this.lastKey) {
        this.lastKey = keyBucket;
        this.cueNonce++;
      }

      return {
        target: 'companion_none',
        side: recommendedGesture === 'wave_hello' ? 'left' : 'right',
        gestureStyle: companionStyle,
        behaviorContext: companionContext,
        recommendedGesture,
        emphasisDetected,
        cueNonce: this.cueNonce,
        glanceSide: 'center',
      };
    }

    // Spatial Intelligence / Presenter Mode
    let target: PresenterTargetType = 'research_finding';
    let side: 'left' | 'right' | 'center' = 'right';
    let gestureStyle: PresentationCue['gestureStyle'] = 'open_palm';
    let behaviorContext: RobotBehaviorContext =
      layoutType === 'explainer' || activeView === 'explainer'
        ? 'explaining'
        : 'presenting_research';
    let recommendedGesture: BodyGestureId | null = 'open_palm_explain';

    if (presenterGazeBias.x < -1.2) {
      side = 'left';
    } else if (presenterGazeBias.x > 1.2) {
      side = 'right';
    }

    const emphasisDetected =
      faceState === 'speaking' &&
      (EMPHASIS_CUE_RE.test(lowerSentence) || NUMBER_CUE_RE.test(lowerSentence));

    if (isFarewell) {
      target = 'research_finding';
      side = 'right';
      gestureStyle = 'greeting';
      behaviorContext = 'greeting';
      recommendedGesture = 'wave_goodbye';
    } else if (
      (userIsFrustrated || REASSURE_CUE_RE.test(lowerSentence)) &&
      faceState === 'speaking' &&
      !hasSelectedChartPoint
    ) {
      gestureStyle = 'open_palm';
      behaviorContext = 'explaining';
      recommendedGesture = 'reassuring_open_hand';
    } else if (
      isGreetingSpeech &&
      !hasSelectedChartPoint &&
      !selectedCardId
    ) {
      target = 'research_finding';
      side = 'left';
      gestureStyle = 'greeting';
      behaviorContext = 'greeting';
      recommendedGesture = 'wave_hello';
    } else if (
      hasSelectedChartPoint ||
      activeView === 'statistics' ||
      layoutType === 'data' ||
      /\b(chart|data|trend|graph|figure|metric|increase|decline)\b/.test(
        lowerSentence
      )
    ) {
      target = 'chart';
      side = 'right';
      gestureStyle = 'data_indicate';
      behaviorContext = emphasisDetected ? 'emphasizing' : 'presenting_research';
      recommendedGesture = hasSelectedChartPoint
        ? 'point_target'
        : NUMBER_CUE_RE.test(lowerSentence)
        ? 'emphasize_number'
        : 'introduce_chart';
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
      recommendedGesture = 'compare_alternating';
    } else if (CONCLUSION_CUE_RE.test(lowerSentence)) {
      target = 'research_finding';
      side = 'center';
      gestureStyle = 'emphasize';
      behaviorContext = 'emphasizing';
      recommendedGesture = 'conclude_both_hands';
    } else if (QUESTION_CUE_RE.test(activeSentence)) {
      gestureStyle = 'open_palm';
      behaviorContext = 'explaining';
      recommendedGesture = 'question_head_tilt';
    } else if (activeView === 'news' || layoutType === 'news') {
      target = 'news_card';
      side = presenterGazeBias.x < -1.2 ? 'left' : 'right';
      gestureStyle = emphasisDetected ? 'emphasize' : 'open_palm';
      behaviorContext = emphasisDetected ? 'emphasizing' : 'presenting_research';
      recommendedGesture = emphasisDetected ? 'emphasize_number' : 'open_palm_explain';
    } else if (
      activeView === 'sources' ||
      /\b(source|report|evidence|according to|published)\b/.test(lowerSentence)
    ) {
      target = 'supporting_evidence';
      side = 'right';
      gestureStyle = 'open_palm';
      behaviorContext = 'presenting_research';
      recommendedGesture = 'point_right';
    } else if (emphasisDetected) {
      gestureStyle = 'emphasize';
      behaviorContext = 'emphasizing';
      recommendedGesture = NUMBER_CUE_RE.test(lowerSentence)
        ? 'emphasize_number'
        : 'one_hand_emphasis';
    } else if (selectedCardId && presenterGazeBias.x < -1.2) {
      target = 'research_finding';
      side = 'left';
      gestureStyle = 'open_palm';
      recommendedGesture = 'point_left';
    } else if (faceState === 'speaking' && typeof activeSentenceIndex === 'number') {
      if (activeSentenceIndex % 3 === 1 && !selectedCardId) {
        side = side === 'right' ? 'left' : 'right';
        gestureStyle = 'open_palm';
        recommendedGesture = 'both_hands_explain';
      } else if (activeSentenceIndex % 3 === 2) {
        gestureStyle = 'data_indicate';
        recommendedGesture = side === 'left' ? 'point_left' : 'point_right';
      } else {
        recommendedGesture = 'open_palm_explain';
      }
    } else if (faceState === 'idle' && !selectedCardId) {
      recommendedGesture = 'return_neutral';
    }

    const sentenceBucket =
      typeof activeSentenceIndex === 'number'
        ? `s:${activeSentenceIndex}`
        : `len:${Math.floor(spokenText.length / 72)}`;
    const cueBucket = `${target}:${side}:${activeView}:${selectedCardId || ''}:${behaviorContext}:${recommendedGesture || 'none'}:${sentenceBucket}`;
    if (cueBucket !== this.lastKey) {
      this.lastKey = cueBucket;
      this.cueNonce++;
    }

    return {
      target,
      side,
      gestureStyle,
      behaviorContext,
      recommendedGesture,
      emphasisDetected,
      cueNonce: this.cueNonce,
      glanceSide: faceState === 'speaking' || Boolean(selectedCardId) ? side : 'center',
    };
  }
}
