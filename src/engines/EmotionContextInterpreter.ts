import {
  CommunicationState,
  CompanionDeliveryTone,
  CompanionEmotion,
  ExpressionBlend,
} from '../types';

const EXCITED_NEWS_RE =
  /\b(got the job|engaged|pregnant|promoted|passed|graduated|won|accepted|launched|great news|best news|awesome news|finally did it|amazing|incredible|so excited)\b/i;
const PLAYFUL_USER_RE =
  /\b(haha|hehe|lol|lmao|joke|funny|tease|kidding|silly|bet you)\b|[😂🤣😜😄]/i;
const SURPRISED_RE =
  /\b(wait what|seriously\?|no way|are you kidding|out of nowhere|plot twist|whoa|unreal|didn'?t expect|shocked|mind blown)\b/i;
const CONFUSED_RE =
  /\b(confus(?:ed|ing)|(?:i )?don'?t (?:get|understand)|(?:doesn'?t|makes no) sense|lost me|what do you mean|huh\??|wait why|not following|stuck on)\b/i;
const SERIOUS_CONCERN_RE =
  /\b(worried|stressed|stressful|anxious|sad|upset|exhausted|rough(?:\s+|,\s*\w+\s+)(?:day|week|time|month)|bad day|hard week|overwhelmed|hurts|failed|lost my|hospital|sick|scared|nervous|tough week|burnt out|burned out)\b/i;
const CURIOUS_RE =
  /\b(wonder|curious|interesting|why would|how come|what happens if|tell me more|do you ever|what if)\b/i;

const REPLY_AMUSED_RE =
  /\b(haha|heh|guilty as charged|fair point|honestly|plot twist|to be fair|classic|can'?t blame)\b/i;
const REPLY_SURPRISED_RE =
  /\b(whoa|wait really|no way|seriously|didn'?t see that coming|wild)\b/i;
const REPLY_EXCITED_RE =
  /\b(congrats|congratulations|that'?s huge|incredible|amazing|love that|so happy for you|well deserved)\b/i;
const REPLY_CONCERNED_RE =
  /\b(i'?m (?:so )?sorry|sorry you'?re|sorry to hear|that sounds tough|i hear you|take a (?:deep )?breath|rough|take it easy|here with you|here for you|right here if|makes total sense you feel)\b/i;
const REPLY_CURIOUS_RE =
  /\b(wait,|curious|makes me wonder|interesting|tell me|what made you)\b|\?$/i;

export interface EmotionInterpretationInput {
  faceState: CommunicationState;
  userText: string;
  assistantText: string;
  isSpeaking: boolean;
  serverCue?: Partial<ExpressionBlend> | null;
}

/**
 * Interprets conversational context calmly and proportionately to select authentic
 * primary + secondary facial expressions and speaking delivery tones without melodrama.
 */
export class EmotionContextInterpreter {
  static inferUserMood(
    userText: string
  ): 'playful' | 'serious' | 'excited' | 'confused' | 'curious' | 'neutral' {
    const clean = userText.trim();
    if (!clean) return 'neutral';
    if (SERIOUS_CONCERN_RE.test(clean)) return 'serious';
    if (EXCITED_NEWS_RE.test(clean)) return 'excited';
    if (CONFUSED_RE.test(clean)) return 'confused';
    if (PLAYFUL_USER_RE.test(clean)) return 'playful';
    if (CURIOUS_RE.test(clean) || SURPRISED_RE.test(clean)) return 'curious';
    return 'neutral';
  }

  static interpret(input: EmotionInterpretationInput): ExpressionBlend {
    const { faceState, userText, assistantText, isSpeaking, serverCue } = input;
    const u = userText.trim();
    const a = assistantText.trim();

    // 1. Listening: attentive gaze-lock subtly tinted by what the user just talked about
    if (faceState === 'listening') {
      const mood = this.inferUserMood(u);
      if (mood === 'serious') {
        return {
          primary: 'listening',
          secondary: 'concerned',
          secondaryWeight: 0.35,
          intensity: 0.85,
          deliveryTone: 'concerned',
        };
      }
      if (mood === 'playful' || mood === 'excited') {
        return {
          primary: 'listening',
          secondary: 'happy',
          secondaryWeight: 0.3,
          intensity: 0.9,
          deliveryTone: 'warm',
        };
      }
      return {
        primary: 'listening',
        secondary: 'curious',
        secondaryWeight: 0.25,
        intensity: 0.88,
        deliveryTone: 'warm',
      };
    }

    // 2. Thinking: reflective upward-diagonal slight brow focus
    if (faceState === 'thinking') {
      const mood = this.inferUserMood(u);
      return {
        primary: 'thinking',
        secondary: mood === 'serious' ? 'concerned' : mood === 'confused' ? 'curious' : 'focused',
        secondaryWeight: 0.3,
        intensity: 0.85,
        deliveryTone: mood === 'serious' ? 'concerned' : 'thoughtful',
      };
    }

    // 3. Respect calibrated server-emitted companion cue when available
    if (serverCue?.primary && serverCue.primary !== 'neutral') {
      return {
        primary: serverCue.primary,
        secondary: serverCue.secondary || (isSpeaking ? 'speaking' : null),
        secondaryWeight: serverCue.secondaryWeight ?? 0.28,
        intensity: serverCue.intensity ?? 0.92,
        deliveryTone:
          serverCue.deliveryTone ||
          this.emotionToTone(serverCue.primary),
      };
    }

    // 4. Understanding beat right as user finishes or response starts
    if (faceState === 'understanding') {
      const mood = this.inferUserMood(u);
      if (mood === 'serious') {
        return {
          primary: 'concerned',
          secondary: 'focused',
          secondaryWeight: 0.35,
          intensity: 0.85,
          deliveryTone: 'concerned',
        };
      }
      if (SURPRISED_RE.test(u)) {
        return {
          primary: 'surprised',
          secondary: 'curious',
          secondaryWeight: 0.4,
          intensity: 0.88,
          deliveryTone: 'surprised',
        };
      }
      if (mood === 'confused') {
        return {
          primary: 'curious',
          secondary: 'confused',
          secondaryWeight: 0.3,
          intensity: 0.85,
          deliveryTone: 'thoughtful',
        };
      }
      return {
        primary: mood === 'excited' ? 'excited' : 'happy',
        secondary: 'curious',
        secondaryWeight: 0.28,
        intensity: 0.88,
        deliveryTone: mood === 'excited' ? 'excited' : 'warm',
      };
    }

    // 5. Speaking or recently spoken conversational expression
    if (a) {
      if (REPLY_CONCERNED_RE.test(a) || SERIOUS_CONCERN_RE.test(u)) {
        return {
          primary: 'concerned',
          secondary: 'focused',
          secondaryWeight: 0.25,
          intensity: 0.88,
          deliveryTone: 'concerned',
        };
      }
      if (REPLY_EXCITED_RE.test(a) || EXCITED_NEWS_RE.test(u)) {
        return {
          primary: 'excited',
          secondary: 'happy',
          secondaryWeight: 0.35,
          intensity: 0.96,
          deliveryTone: 'excited',
        };
      }
      if (REPLY_AMUSED_RE.test(a) || PLAYFUL_USER_RE.test(u)) {
        return {
          primary: 'amused',
          secondary: 'happy',
          secondaryWeight: 0.32,
          intensity: 0.92,
          deliveryTone: 'amused',
        };
      }
      if (REPLY_SURPRISED_RE.test(a) || SURPRISED_RE.test(u)) {
        return {
          primary: 'surprised',
          secondary: 'curious',
          secondaryWeight: 0.35,
          intensity: 0.9,
          deliveryTone: 'surprised',
        };
      }
      if (CONFUSED_RE.test(u)) {
        return {
          primary: 'curious',
          secondary: 'happy',
          secondaryWeight: 0.22,
          intensity: 0.86,
          deliveryTone: 'thoughtful',
        };
      }
      if (REPLY_CURIOUS_RE.test(a)) {
        return {
          primary: 'curious',
          secondary: isSpeaking ? 'happy' : null,
          secondaryWeight: 0.26,
          intensity: 0.86,
          deliveryTone: 'curious',
        };
      }
      if (isSpeaking) {
        return {
          primary: 'happy',
          secondary: 'speaking',
          secondaryWeight: 0.25,
          intensity: 0.82,
          deliveryTone: 'warm',
        };
      }
    }

    // 6. Calm, warmly present idle resting state
    return {
      primary: 'neutral',
      secondary: 'happy',
      secondaryWeight: 0.18,
      intensity: 0.78,
      deliveryTone: 'casual',
    };
  }

  static emotionToTone(emotion: CompanionEmotion): CompanionDeliveryTone {
    switch (emotion) {
      case 'amused':
        return 'amused';
      case 'excited':
        return 'excited';
      case 'surprised':
        return 'surprised';
      case 'curious':
        return 'curious';
      case 'concerned':
        return 'concerned';
      case 'thinking':
      case 'confused':
        return 'thoughtful';
      case 'focused':
        return 'focused';
      case 'happy':
        return 'warm';
      default:
        return 'casual';
    }
  }
}
