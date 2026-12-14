import { CompanionDeliveryTone, CompanionEmotion } from '../types';

export interface HumorAssessment {
  shouldUseHumor: boolean;
  isExplicitJokeRequest: boolean;
  userUsedHumor: boolean;
  recommendedAngle: 'none' | 'light_wit' | 'joke_setup' | 'playful_callback' | 'gentle_banter';
  avoidedJokeThemes: string[];
  suggestedThemeTag: string;
}

export interface SentenceDeliveryTiming {
  pauseBeforeMs: number;
  emotionOverride?: CompanionEmotion;
  toneOverride?: CompanionDeliveryTone;
  isPunchline: boolean;
}

const SERIOUS_DISTRESS_RE =
  /\b(died|passed away|funeral|grief|depressed|suicid|panic attack|hospital|emergency|fired|laid off|divorce|breakup|heartbroken|scared|terrified|anxious|overwhelmed|crying|lost my job|bad news|serious|worried sick)\b/i;

const EXPLICIT_JOKE_RE =
  /\b(tell me (?:a |an |one )?(?:[a-z]+\s+){0,2}joke|say something funny|make me laugh|(?:got|know) (?:any|a)(?:\s+[a-z]+)? jokes?|another joke|hit me with a(?:\s+[a-z]+)? joke|cheer me up)\b/i;

const USER_PLAYFUL_RE =
  /\b(haha|hehe|lol|lmao|rofl|jk|just kidding|teasing|funny|hilarious|bet you can'?t|you nerd|silly)\b|[😂🤣😜😏😄]/i;

const JOKE_THEME_ANGLES = [
  'observational-everyday-life',
  'tech-irony-minimal',
  'unexpected-wordplay',
  'dry-deadpan-observation',
  'human-quirks',
  'quick-situational-twist',
];

/**
 * Manages natural conversational humor without repeating jokes, forcing humor
 * during serious moments, or relying on robotic joke formulas.
 */
export class ConversationalHumorEngine {
  private usedThemeHistory: string[] = [];
  private usedJokeFingerprints: string[] = [];

  assessTurn(userInput: string, recentTurns: Array<{ role: string; content: string }>): HumorAssessment {
    const text = userInput.trim();
    const recentCombined = recentTurns
      .slice(-3)
      .map((t) => t.content)
      .join(' ');

    const isSerious =
      SERIOUS_DISTRESS_RE.test(text) || SERIOUS_DISTRESS_RE.test(recentCombined);
    const isExplicitJokeRequest = EXPLICIT_JOKE_RE.test(text);
    const userUsedHumor = USER_PLAYFUL_RE.test(text);

    if (isSerious && !isExplicitJokeRequest) {
      return {
        shouldUseHumor: false,
        isExplicitJokeRequest: false,
        userUsedHumor: false,
        recommendedAngle: 'none',
        avoidedJokeThemes: [...this.usedJokeFingerprints],
        suggestedThemeTag: 'none',
      };
    }

    const availableThemes = JOKE_THEME_ANGLES.filter(
      (t) => !this.usedThemeHistory.slice(-3).includes(t)
    );
    const pickedTheme =
      availableThemes[Math.floor(Math.random() * availableThemes.length)] ||
      JOKE_THEME_ANGLES[0];

    if (isExplicitJokeRequest) {
      this.usedThemeHistory.push(pickedTheme);
      if (this.usedThemeHistory.length > 8) this.usedThemeHistory.shift();
      return {
        shouldUseHumor: true,
        isExplicitJokeRequest: true,
        userUsedHumor,
        recommendedAngle: 'joke_setup',
        avoidedJokeThemes: [...this.usedJokeFingerprints],
        suggestedThemeTag: pickedTheme,
      };
    }

    if (userUsedHumor) {
      return {
        shouldUseHumor: true,
        isExplicitJokeRequest: false,
        userUsedHumor: true,
        recommendedAngle: 'gentle_banter',
        avoidedJokeThemes: [...this.usedJokeFingerprints],
        suggestedThemeTag: pickedTheme,
      };
    }

    // Occasional light wit when conversation is relaxed & casual (not every turn)
    const assistantTurnsSinceJoke = this.turnsSinceHumor(recentTurns);
    const isCasualBanter = text.length < 110 && !/\b(error|bug|crash|fail|urgent)\b/i.test(text);
    const shouldSlipLightWit = isCasualBanter && assistantTurnsSinceJoke >= 3;

    return {
      shouldUseHumor: shouldSlipLightWit,
      isExplicitJokeRequest: false,
      userUsedHumor: false,
      recommendedAngle: shouldSlipLightWit ? 'light_wit' : 'none',
      avoidedJokeThemes: [...this.usedJokeFingerprints],
      suggestedThemeTag: pickedTheme,
    };
  }

  recordDeliveredJoke(responseText: string): void {
    const normalized = responseText
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .trim()
      .slice(0, 52);
    if (!normalized) return;
    if (!this.usedJokeFingerprints.includes(normalized)) {
      this.usedJokeFingerprints.push(normalized);
      if (this.usedJokeFingerprints.length > 14) {
        this.usedJokeFingerprints.shift();
      }
    }
  }

  getUsedFingerprints(): string[] {
    return [...this.usedJokeFingerprints];
  }

  private turnsSinceHumor(recentTurns: Array<{ role: string; content: string }>): number {
    let count = 0;
    for (let i = recentTurns.length - 1; i >= 0; i--) {
      const msg = recentTurns[i];
      if (msg.role === 'assistant') {
        const lower = msg.content.toLowerCase();
        if (
          this.usedJokeFingerprints.some((fp) => lower.includes(fp.slice(0, 18))) ||
          /\b(kidding|punchline|guilty as charged|fair point)\b/.test(lower)
        ) {
          return count;
        }
        count++;
      }
    }
    return count + 2;
  }

  /**
   * Detects natural setup -> brief beat -> punchline pacing across spoken sentences
   * so jokes land with an organic ~220ms pause and amused expression rather than monotone delivery.
   */
  static analyzeSentenceTiming(
    sentence: string,
    index: number,
    totalOrPrevious: string
  ): SentenceDeliveryTiming {
    const clean = sentence.trim();
    const prev = totalOrPrevious.trim();
    const prevLooksLikeSetup =
      index > 0 &&
      prev.length > 12 &&
      (prev.endsWith('?') || prev.endsWith('...') || /\b(asked|walks into|difference between|heard the one|you know what)\b/i.test(prev));

    const looksLikePunchline =
      prevLooksLikeSetup ||
      (index > 0 &&
        clean.length < 95 &&
        /\b(turns out|basically|guilty|apparently|plot twist|classic|wait for it)\b|[!]$/.test(
          clean
        ));

    if (looksLikePunchline) {
      return {
        pauseBeforeMs: prevLooksLikeSetup ? 220 : 120,
        emotionOverride: 'amused',
        toneOverride: 'amused',
        isPunchline: true,
      };
    }

    if (clean.endsWith('?') && index === 0 && clean.length < 90) {
      return {
        pauseBeforeMs: 0,
        emotionOverride: 'curious',
        toneOverride: 'playful',
        isPunchline: false,
      };
    }

    return {
      pauseBeforeMs: 0,
      isPunchline: false,
    };
  }
}
