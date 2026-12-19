import {
  CommunicationState,
  CompanionDeliveryTone,
  CompanionEmotion,
  ExpressionBlend,
} from '../types';

const EXCITED_NEWS_RE =
  /\b(got the job|engaged|pregnant|promoted|passed|graduated|won|accepted|launched|great news|best news|awesome news|finally did it|amazing|incredible|so excited)\b/i;
const PLAYFUL_USER_RE =
  /\b(haha|hehe|lol|lmao|joke|funny|tease|kidding|silly|bet you|make me laugh|knock knock|pun)\b|[😂🤣😜😄]/i;
const GREETING_USER_RE =
  /^\s*(?:hi+|hey+|hello+|yo|howdy|good\s+(?:morning|afternoon|evening)|greetings|what'?s up)\b/i;
const SURPRISED_RE =
  /\b(wait what|seriously\?|no way|are you kidding|out of nowhere|plot twist|whoa|unreal|didn'?t expect|shocked|mind blown)\b/i;
const CONFUSED_RE =
  /\b(confus(?:ed|ing)|(?:i )?don'?t (?:get|understand)|(?:doesn'?t|makes no) sense|lost me|what do you mean|huh\??|wait why|not following|stuck on)\b/i;
const USER_FRUSTRATION_RE =
  /\b(frustrat(?:ed|ing|ion)|annoy(?:ed|ing)|fed up|nothing works|not working|doesn'?t work|keeps? failing|broken again|sick of|tired of|stuck on this|irritat(?:ed|ing)|driving me crazy)\b/i;
const SERIOUS_CONCERN_RE =
  /\b(worried|stressed|stressful|anxious|sad|upset|exhausted|rough(?:\s+|,\s*\w+\s+)(?:day|week|time|month)|bad day|hard week|overwhelmed|hurts|failed|lost my|hospital|sick|scared|nervous|tough week|burnt out|burned out|sorry to hear)\b/i;
const COMPLICATED_QUESTION_RE =
  /\b(complicated|complex|counterintuitive|paradox|quantum|relativity|entanglement|thermodynamics|consciousness|trade-?offs?|hard to understand|how does .* actually|why is .* so)\b/i;
const CURIOUS_RE =
  /\b(wonder|curious|interesting|why would|how come|what happens if|tell me more|do you ever|what if)\b/i;

const REPLY_PLAYFUL_RE =
  /\b(tease|kidding|plot twist|wait for it|guilty as charged|fair game|cheeky|dare you|bet you)\b|[😜😏]/i;
const REPLY_LAUGHING_RE =
  /\b(haha+|hahaha+|lol|lmao|hilarious|cracking up|couldn'?t stop laughing|burst out laughing)\b|[😂🤣]/i;
const REPLY_AMUSED_RE =
  /\b(haha|heh|fair point|honestly|to be fair|classic|can'?t blame)\b/i;
const REPLY_SHOCKED_RE =
  /\b(jaw.?drop|no way|are you serious|unbelievable|mind.?blown|shocked|stunned)\b|[😱🤯]/i;
const REPLY_SURPRISED_RE =
  /\b(whoa|wait really|no way|seriously|didn'?t see that coming|wild|remarkable|astonishing)\b/i;
const REPLY_EXCITED_RE =
  /\b(congrats|congratulations|that'?s huge|incredible|amazing|love that|so happy for you|well deserved|breakthrough)\b/i;
const REPLY_HAPPY_RE =
  /\b(glad|welcome|great to hear|happy to|nice!|sounds lovely|good to see you|hey there|morning|afternoon|evening|awesome)\b/i;
const REPLY_CRYING_RE =
  /\b(heartbroken|crying|sobbing|tears|devastated|grieving)\b|[😭😢]/i;
const REPLY_SAD_RE =
  /\b(sad|lonely|downhearted|disappointed|miss them|bummed|heavy day)\b|[😞😔]/i;
const REPLY_ANGRY_RE =
  /\b(furious|infuriating|unacceptable|outrageous)\b|[😠😡]/i;
const REPLY_SLEEPY_RE =
  /\b(sleepy|exhausted|yawn|bedtime|late night|need sleep|so tired|drowsy)\b|[😴🥱]/i;
const REPLY_EMBARRASSED_RE =
  /\b(blush|embarrass|oops|awkward|shy|my bad|caught me)\b|[😳🙈]/i;
const REPLY_CALM_RE =
  /\b(peaceful|breathe|calm down|serene|quiet moment|take it slow|relaxed)\b/i;
const REPLY_CONCERNED_RE =
  /\b(i'?m (?:so )?sorry|sorry you'?re|sorry to hear|that sounds (?:tough|rough|frustrating)|i hear you|take a (?:deep )?breath|rough|take it easy|here with you|here for you|right here if|makes total sense|step by step together|let'?s untangle|risk|warning|unfortunately)\b/i;
const REPLY_CURIOUS_RE =
  /\b(wait,|curious|makes me wonder|interesting|tell me|what made you|fascinating)\b|\?$/i;

export interface EmotionInterpretationInput {
  faceState: CommunicationState;
  userText: string;
  assistantText: string;
  isSpeaking: boolean;
  isExplainer?: boolean;
  reactionFrequency?: number; // 0..100
  serverCue?: Partial<ExpressionBlend> | null;
}

/**
 * Interprets conversational context calmly and proportionately to select authentic
 * primary + secondary facial expressions and speaking delivery tones without forced smiling.
 */
export class EmotionContextInterpreter {
  static inferUserMood(
    userText: string
  ): 'playful' | 'serious' | 'frustrated' | 'excited' | 'confused' | 'curious' | 'neutral' {
    const clean = userText.trim();
    if (!clean) return 'neutral';
    if (USER_FRUSTRATION_RE.test(clean)) return 'frustrated';
    if (SERIOUS_CONCERN_RE.test(clean) || REPLY_CRYING_RE.test(clean)) return 'serious';
    if (EXCITED_NEWS_RE.test(clean)) return 'excited';
    if (CONFUSED_RE.test(clean)) return 'confused';
    if (PLAYFUL_USER_RE.test(clean)) return 'playful';
    if (CURIOUS_RE.test(clean) || SURPRISED_RE.test(clean) || COMPLICATED_QUESTION_RE.test(clean)) {
      return 'curious';
    }
    return 'neutral';
  }

  static interpret(input: EmotionInterpretationInput): ExpressionBlend {
    const {
      faceState,
      userText,
      assistantText,
      isSpeaking,
      isExplainer = false,
      reactionFrequency = 70,
      serverCue,
    } = input;
    const u = userText.trim();
    const a = assistantText.trim();
    const freqScale = Math.max(0.45, Math.min(1.15, 0.5 + (reactionFrequency / 100) * 0.65));
    const userIsFrustrated = USER_FRUSTRATION_RE.test(u);
    const userIsDistressed = userIsFrustrated || SERIOUS_CONCERN_RE.test(u) || REPLY_CRYING_RE.test(u);
    const isGreetingTurn = GREETING_USER_RE.test(u) && u.length < 75 && !userIsDistressed;
    const isComplicatedQuestion = COMPLICATED_QUESTION_RE.test(u);

    // 1. Listening: attentive gaze-lock subtly tinted by what the user is saying
    if (faceState === 'listening') {
      const mood = this.inferUserMood(u);
      if (mood === 'frustrated' || mood === 'serious') {
        return {
          primary: 'listening',
          secondary: 'concerned',
          secondaryWeight: 0.42,
          intensity: 0.9,
          deliveryTone: 'concerned',
        };
      }
      if (mood === 'playful' || mood === 'excited') {
        return {
          primary: 'listening',
          secondary: 'playful',
          secondaryWeight: 0.3,
          intensity: 0.92,
          deliveryTone: 'playful',
        };
      }
      return {
        primary: 'listening',
        secondary: 'curious',
        secondaryWeight: 0.3,
        intensity: 0.9,
        deliveryTone: 'warm',
      };
    }

    // 2. Thinking: reflective head poise & thoughtful concentration
    if (faceState === 'thinking') {
      const mood = this.inferUserMood(u);
      return {
        primary: 'thinking',
        secondary:
          mood === 'frustrated' || mood === 'serious'
            ? 'concerned'
            : mood === 'confused' || isComplicatedQuestion
            ? 'curious'
            : 'focused',
        secondaryWeight: 0.34,
        intensity: 0.9,
        deliveryTone:
          mood === 'frustrated' || mood === 'serious' ? 'concerned' : 'thoughtful',
      };
    }

    // 3. Guard against inappropriate cheerfulness OR mirrored anger on frustration / serious turns
    if (
      (userIsDistressed || REPLY_CONCERNED_RE.test(a)) &&
      (!serverCue?.primary ||
        [
          'happy',
          'laughing',
          'amused',
          'playful',
          'excited',
          'angry',
          'neutral',
          'speaking',
        ].includes(serverCue.primary))
    ) {
      return {
        primary: REPLY_CRYING_RE.test(u) ? 'sad' : 'concerned',
        secondary: 'focused',
        secondaryWeight: 0.24,
        intensity: 0.94,
        deliveryTone: 'concerned',
      };
    }

    // 4. Respect calibrated server-emitted companion cue when available
    if (serverCue?.primary && serverCue.primary !== 'neutral') {
      const safePrimary =
        userIsFrustrated && serverCue.primary === 'angry'
          ? 'concerned'
          : serverCue.primary;
      return {
        primary: safePrimary,
        secondary:
          serverCue.secondary ??
          (isSpeaking &&
          safePrimary !== 'concerned' &&
          safePrimary !== 'sad' &&
          safePrimary !== 'crying'
            ? 'speaking'
            : null),
        secondaryWeight: serverCue.secondaryWeight ?? 0.25,
        intensity: Math.max(0.45, Math.min(1.15, (serverCue.intensity ?? 0.95) * freqScale)),
        deliveryTone:
          serverCue.deliveryTone ||
          this.emotionToTone(safePrimary, isExplainer),
      };
    }

    // 5. Understanding beat right as user finishes or response starts
    if (faceState === 'understanding') {
      const mood = this.inferUserMood(u);
      if (mood === 'frustrated' || mood === 'serious') {
        return {
          primary: 'concerned',
          secondary: 'focused',
          secondaryWeight: 0.35,
          intensity: 0.92,
          deliveryTone: 'concerned',
        };
      }
      if (SURPRISED_RE.test(u)) {
        return {
          primary: 'surprised',
          secondary: 'curious',
          secondaryWeight: 0.4,
          intensity: 0.92 * freqScale,
          deliveryTone: 'surprised',
        };
      }
      if (isComplicatedQuestion) {
        return {
          primary: 'thinking',
          secondary: 'curious',
          secondaryWeight: 0.34,
          intensity: 0.9,
          deliveryTone: 'thoughtful',
        };
      }
      if (mood === 'confused') {
        return {
          primary: 'confused',
          secondary: 'curious',
          secondaryWeight: 0.35,
          intensity: 0.88,
          deliveryTone: 'thoughtful',
        };
      }
      if (mood === 'playful') {
        return {
          primary: 'playful',
          secondary: 'amused',
          secondaryWeight: 0.3,
          intensity: 0.92 * freqScale,
          deliveryTone: 'playful',
        };
      }
      if (isGreetingTurn) {
        return {
          primary: 'happy',
          secondary: 'curious',
          secondaryWeight: 0.22,
          intensity: 0.92,
          deliveryTone: 'warm',
        };
      }
      return {
        primary: mood === 'excited' ? 'excited' : isExplainer ? 'focused' : 'curious',
        secondary: mood === 'excited' ? 'happy' : null,
        secondaryWeight: 0.28,
        intensity: 0.9,
        deliveryTone: mood === 'excited' ? 'excited' : isExplainer ? 'explaining' : 'warm',
      };
    }

    // 6. Speaking or recently spoken conversational/explainer expression
    if (a) {
      if (REPLY_CRYING_RE.test(u) || REPLY_CRYING_RE.test(a)) {
        return {
          primary: 'crying',
          secondary: 'sad',
          secondaryWeight: 0.3,
          intensity: 0.92 * freqScale,
          deliveryTone: 'concerned',
        };
      }
      if (REPLY_SAD_RE.test(a) || REPLY_SAD_RE.test(u)) {
        return {
          primary: 'sad',
          secondary: 'concerned',
          secondaryWeight: 0.28,
          intensity: 0.92,
          deliveryTone: 'concerned',
        };
      }
      if (userIsDistressed || REPLY_CONCERNED_RE.test(a)) {
        return {
          primary: 'concerned',
          secondary: 'focused',
          secondaryWeight: 0.24,
          intensity: 0.95,
          deliveryTone: 'concerned',
        };
      }
      if (REPLY_LAUGHING_RE.test(a) || REPLY_LAUGHING_RE.test(u)) {
        return {
          primary: 'laughing',
          secondary: 'happy',
          secondaryWeight: 0.3,
          intensity: 0.98 * freqScale,
          deliveryTone: 'amused',
        };
      }
      if (REPLY_SHOCKED_RE.test(a) || REPLY_SHOCKED_RE.test(u)) {
        return {
          primary: 'shocked',
          secondary: 'surprised',
          secondaryWeight: 0.32,
          intensity: 0.98 * freqScale,
          deliveryTone: 'surprised',
        };
      }
      if (REPLY_EXCITED_RE.test(a) || EXCITED_NEWS_RE.test(u)) {
        return {
          primary: 'excited',
          secondary: 'happy',
          secondaryWeight: 0.35,
          intensity: 0.98 * freqScale,
          deliveryTone: 'excited',
        };
      }
      if (REPLY_EMBARRASSED_RE.test(a) || REPLY_EMBARRASSED_RE.test(u)) {
        return {
          primary: 'embarrassed',
          secondary: 'amused',
          secondaryWeight: 0.28,
          intensity: 0.94 * freqScale,
          deliveryTone: 'playful',
        };
      }
      if (REPLY_ANGRY_RE.test(a)) {
        return {
          primary: 'angry',
          secondary: 'focused',
          secondaryWeight: 0.25,
          intensity: 0.88 * freqScale,
          deliveryTone: 'concerned',
        };
      }
      if (REPLY_SLEEPY_RE.test(a) || REPLY_SLEEPY_RE.test(u)) {
        return {
          primary: 'sleepy',
          secondary: 'calm',
          secondaryWeight: 0.3,
          intensity: 0.9,
          deliveryTone: 'casual',
        };
      }
      if (REPLY_PLAYFUL_RE.test(a) || (PLAYFUL_USER_RE.test(u) && /\?$|!$/.test(a))) {
        return {
          primary: 'playful',
          secondary: 'amused',
          secondaryWeight: 0.32,
          intensity: 0.95 * freqScale,
          deliveryTone: 'playful',
        };
      }
      if (REPLY_AMUSED_RE.test(a) || PLAYFUL_USER_RE.test(u)) {
        return {
          primary: 'amused',
          secondary: 'happy',
          secondaryWeight: 0.3,
          intensity: 0.94 * freqScale,
          deliveryTone: 'amused',
        };
      }
      if (REPLY_SURPRISED_RE.test(a) || SURPRISED_RE.test(u)) {
        return {
          primary: 'surprised',
          secondary: 'curious',
          secondaryWeight: 0.35,
          intensity: 0.94 * freqScale,
          deliveryTone: 'surprised',
        };
      }
      if (CONFUSED_RE.test(u) || /\b(tricky|counterintuitive|confusion|misconception)\b/i.test(a)) {
        return {
          primary: isExplainer ? 'curious' : 'confused',
          secondary: 'focused',
          secondaryWeight: 0.28,
          intensity: 0.9,
          deliveryTone: isExplainer ? 'explaining' : 'thoughtful',
        };
      }
      if (isComplicatedQuestion) {
        return {
          primary: isExplainer ? 'focused' : 'curious',
          secondary: 'thinking',
          secondaryWeight: 0.24,
          intensity: 0.9,
          deliveryTone: isExplainer ? 'explaining' : 'curious',
        };
      }
      if (isGreetingTurn) {
        return {
          primary: 'happy',
          secondary: isSpeaking ? 'speaking' : null,
          secondaryWeight: 0.22,
          intensity: 0.92,
          deliveryTone: 'warm',
        };
      }
      if (REPLY_CURIOUS_RE.test(a)) {
        return {
          primary: 'curious',
          secondary: isExplainer ? 'focused' : null,
          secondaryWeight: 0.24,
          intensity: 0.9 * freqScale,
          deliveryTone: 'curious',
        };
      }
      if (REPLY_HAPPY_RE.test(a)) {
        return {
          primary: 'happy',
          secondary: isSpeaking ? 'speaking' : null,
          secondaryWeight: 0.25,
          intensity: 0.9 * freqScale,
          deliveryTone: 'warm',
        };
      }
      if (REPLY_CALM_RE.test(a)) {
        return {
          primary: 'calm',
          secondary: null,
          secondaryWeight: 0,
          intensity: 0.88,
          deliveryTone: 'warm',
        };
      }
      if (isExplainer) {
        return {
          primary: 'focused',
          secondary: isSpeaking ? 'speaking' : null,
          secondaryWeight: 0.28,
          intensity: 0.9,
          deliveryTone: 'explaining',
        };
      }
      if (isSpeaking) {
        return {
          primary: 'speaking',
          secondary: null,
          secondaryWeight: 0,
          intensity: 0.88,
          deliveryTone: 'casual',
        };
      }
    }

    // 7. Calm, attentive resting neutral state (NOT constant smiling)
    return {
      primary: 'neutral',
      secondary: null,
      secondaryWeight: 0,
      intensity: 0.85,
      deliveryTone: 'casual',
    };
  }

  static emotionToTone(
    emotion: CompanionEmotion,
    isExplainer: boolean = false
  ): CompanionDeliveryTone {
    if (isExplainer && (emotion === 'focused' || emotion === 'neutral' || emotion === 'speaking')) {
      return 'explaining';
    }
    switch (emotion) {
      case 'laughing':
      case 'amused':
        return 'amused';
      case 'playful':
      case 'embarrassed':
        return 'playful';
      case 'excited':
        return 'excited';
      case 'surprised':
      case 'shocked':
        return 'surprised';
      case 'curious':
        return 'curious';
      case 'concerned':
      case 'sad':
      case 'crying':
      case 'angry':
        return 'concerned';
      case 'thinking':
      case 'confused':
        return 'thoughtful';
      case 'focused':
        return isExplainer ? 'explaining' : 'focused';
      case 'happy':
      case 'calm':
        return 'warm';
      default:
        return isExplainer ? 'explaining' : 'casual';
    }
  }
}
