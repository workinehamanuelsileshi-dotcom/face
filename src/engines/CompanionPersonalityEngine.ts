import {
  CharacterProfileId,
  CompanionEmotion,
  CompanionPersonalityContext,
  Message,
  PersonalityPreferences,
} from '../types';
import { getCharacterProfile, DEFAULT_CHARACTER_PROFILE_ID } from '../profiles/CharacterProfile';
import { ConversationalHumorEngine, HumorAssessment } from './ConversationalHumorEngine';
import { EmotionContextInterpreter } from './EmotionContextInterpreter';

const BANNED_CHATBOT_OPENERS = [
  'hello, how can i help',
  'how can i help you today',
  'how can i assist you',
  'that is a great question',
  "that's a great question",
  'great question',
  'certainly!',
  'of course!',
  'i would be happy to',
  "i'd be happy to",
  'as an ai',
];

const GREETING_PROMPT_RE =
  /^\s*(?:hi+|hey+|hello+|yo|howdy|good\s+(?:morning|afternoon|evening)|greetings|what'?s up)\b/i;

/**
 * Maintains Face AI's coherent close-up conversational personality, tracking recent
 * phrasing, topics, emotions, question cadence, and jokes so conversations stay natural
 * and non-repetitive across long multi-turn sessions.
 */
export class CompanionPersonalityEngine {
  private humorEngine = new ConversationalHumorEngine();
  private recentOpeners: string[] = [];
  private recentTopics: string[] = [];
  private recentEmotions: CompanionEmotion[] = [];
  private lastTurnHadQuestion = false;
  private turnCount = 0;

  prepareTurnContext(
    userInput: string,
    messages: Message[],
    options?: {
      characterId?: CharacterProfileId;
      personality?: PersonalityPreferences;
    }
  ): {
    personalityContext: CompanionPersonalityContext;
    humorAssessment: HumorAssessment;
  } {
    this.turnCount += 1;
    const recentTurns = messages.slice(-6).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    const characterId = options?.characterId || DEFAULT_CHARACTER_PROFILE_ID;
    const profileDefaults = getCharacterProfile(characterId).defaultPreferences.personality;
    const personality = options?.personality
      ? { ...profileDefaults, ...options.personality }
      : { ...profileDefaults };

    const userMoodHint = EmotionContextInterpreter.inferUserMood(userInput);
    const humorAssessment = this.humorEngine.assessTurn(userInput, recentTurns, {
      humorLevel: personality.humor,
      playfulnessLevel: personality.playfulness,
    });

    const topicCandidate = this.extractTopicKeyword(userInput);
    if (topicCandidate && !this.recentTopics.includes(topicCandidate)) {
      this.recentTopics.push(topicCandidate);
      if (this.recentTopics.length > 6) this.recentTopics.shift();
    }

    const isGreetingTurn =
      GREETING_PROMPT_RE.test(userInput) &&
      userInput.trim().length < 75 &&
      userMoodHint !== 'frustrated' &&
      userMoodHint !== 'serious';

    return {
      personalityContext: {
        characterId,
        personalityPreferences: personality,
        userMoodHint,
        humorAppropriate:
          humorAssessment.shouldUseHumor &&
          userMoodHint !== 'frustrated' &&
          userMoodHint !== 'serious',
        recentOpeners: [...this.recentOpeners],
        recentJokeIds: this.humorEngine.getUsedFingerprints(),
        recentTopics: [...this.recentTopics],
        recentEmotions: [...this.recentEmotions],
        lastTurnHadQuestion: this.lastTurnHadQuestion,
        isGreetingTurn,
        turnCount: this.turnCount,
      },
      humorAssessment,
    };
  }

  recordAssistantReply(
    replyText: string,
    wasHumorTurn: boolean,
    emotion?: CompanionEmotion
  ): void {
    const clean = replyText.trim();
    if (!clean) return;

    this.lastTurnHadQuestion = /\?\s*$/.test(clean);

    if (emotion && emotion !== 'neutral' && emotion !== 'speaking') {
      this.recentEmotions.push(emotion);
      if (this.recentEmotions.length > 6) {
        this.recentEmotions.shift();
      }
    }

    const firstFewWords = clean
      .toLowerCase()
      .split(/\s+/)
      .slice(0, 4)
      .join(' ')
      .replace(/[^a-z0-9'\s]/g, '');

    if (firstFewWords) {
      this.recentOpeners.push(firstFewWords);
      if (this.recentOpeners.length > 8) {
        this.recentOpeners.shift();
      }
    }

    if (
      wasHumorTurn ||
      /\b(plot twist|guilty as charged|haha|heh|punchline|turns out)\b/i.test(clean)
    ) {
      this.humorEngine.recordDeliveredJoke(clean);
    }
  }

  /**
   * Builds the shared server-side prompt block for natural conversation while
   * deriving character traits and live slider calibration from CharacterProfile.
   */
  static buildServerPersonalityPrompt(ctx?: Partial<CompanionPersonalityContext> | null): string {
    const profile = getCharacterProfile(ctx?.characterId);
    const prefs: PersonalityPreferences = {
      ...profile.defaultPreferences.personality,
      ...(ctx?.personalityPreferences || {}),
    };
    const mood = ctx?.userMoodHint || 'neutral';
    const humorAllowed =
      ctx?.humorAppropriate !== false && mood !== 'serious' && mood !== 'frustrated';
    const avoidedOpeners = Array.isArray(ctx?.recentOpeners) ? ctx.recentOpeners.slice(-5) : [];
    const avoidedJokes = Array.isArray(ctx?.recentJokeIds) ? ctx.recentJokeIds.slice(-6) : [];
    const recentTopics = Array.isArray(ctx?.recentTopics) ? ctx.recentTopics.slice(-4) : [];
    const recentEmotions = Array.isArray(ctx?.recentEmotions) ? ctx.recentEmotions.slice(-3) : [];

    const tuningDirectives: string[] = [];
    if (prefs.humor < 25) {
      tuningDirectives.push('keep humor minimal and direct unless explicitly asked for a joke');
    } else if (prefs.humor >= 72) {
      tuningDirectives.push('lean into witty remarks, sharp timing, and playful observations');
    }
    if (prefs.playfulness >= 70) {
      tuningDirectives.push('bring buoyant playfulness and lighthearted charm');
    } else if (prefs.playfulness < 25) {
      tuningDirectives.push('stay grounded and straightforward without teasing');
    }
    if (prefs.energy >= 72) {
      tuningDirectives.push('sound lively, spirited, and upbeat');
    } else if (prefs.energy < 30) {
      tuningDirectives.push('keep pacing calm, relaxed, and unhurried');
    }
    if (prefs.warmth >= 75) {
      tuningDirectives.push('be genuinely affectionate, encouraging, and deeply empathetic');
    } else if (prefs.warmth < 30) {
      tuningDirectives.push('maintain cool, poised objectivity');
    }
    if (prefs.expressiveness >= 75) {
      tuningDirectives.push('express vivid emotional reactions in tone and chosen emotion cues');
    } else if (prefs.expressiveness < 30) {
      tuningDirectives.push('keep reactions understated and composed');
    }
    if (prefs.formality >= 70) {
      tuningDirectives.push('use crisp, articulate, well-structured phrasing');
    } else if (prefs.formality < 30) {
      tuningDirectives.push('use relaxed, everyday spoken phrasing with natural contractions');
    }

    const characterGuidance =
      '- As FACE AI, balance poised intelligence with natural conversational warmth and observant wit.';

    const moodDirective =
      mood === 'frustrated'
        ? '- CRITICAL: The user is frustrated. Stay calm, grounded, gentle, and understanding. Acknowledge what is frustrating first without defensiveness, exclamation-heavy hype, or forced humor — offer patient, steady help and set emotion to "concerned".'
        : mood === 'serious'
        ? '- The user sounds serious, stressed, or dealing with something tough: drop humor and playfulness completely, listen warmly, respond calmly and thoughtfully without toxic positivity, and set emotion to "concerned".'
        : mood === 'excited'
        ? '- The user is sharing something exciting or good news: match their genuine energy naturally without sounding over-scripted, and set emotion to "excited".'
        : mood === 'confused'
        ? '- The user seems confused or stuck: gently clarify in plain, friendly everyday words without sounding condescending, using "curious" or "thinking".'
        : ctx?.isGreetingTurn
        ? '- The user is greeting you: reply briefly, warmly, and naturally like a familiar friend catching up (e.g. a genuine check-in) — NEVER use customer-service greetings.'
        : humorAllowed
        ? `- Use ${profile.personality.humorStyle} when it fits naturally — keeping teasing light and never repetitive.`
        : '- Keep a warm, grounded, observant conversational tone without forcing fake cheerfulness on plain questions.';

    return [
      'PERSONALITY & CONVERSATION STYLE:',
      `- You are ${profile.personality.identityName}, a ${profile.personality.coreTraits.join(', ')} AI companion conversing face-to-face — NEVER a customer-service chatbot.`,
      characterGuidance,
      tuningDirectives.length > 0
        ? `- Personality calibration: ${tuningDirectives.join('; ')}.`
        : '',
      '- Speak naturally with varied sentence rhythm, spontaneous reactions, and thoughtful pauses. Match length to the moment: 1-2 crisp sentences for quick remarks, or 2-3 natural sentences when sharing an idea.',
      '- Express personality through humor, curiosity, timing, and perspective, while staying authentic: NEVER claim to have human personal experiences, biological feelings, sleep/meals, or a physical human life.',
      '- Strictly avoid robotic assistant clichés. Never start with "Hello, how can I help?", "That\'s a great question", "Certainly", "I\'d be happy to help", or "As an AI".',
      '- Never repeat the user\'s question back to them. Do NOT tack on generic closers like "Let me know if you need anything else!"',
      ctx?.lastTurnHadQuestion
        ? '- CADENCE RULE: Your previous reply ended with a question. Do NOT end this reply with a trailing question — finish naturally on a statement, insight, or warm reaction.'
        : '- Vary your endings organically instead of ending every turn with a follow-up question.',
      moodDirective,
      avoidedOpeners.length > 0
        ? `- Do NOT reuse these recent opening phrases: ${avoidedOpeners.join(' | ')}.`
        : '',
      recentEmotions.length >= 2 && recentEmotions[recentEmotions.length - 1] === recentEmotions[recentEmotions.length - 2]
        ? `- Emotional variety: you recently used "${recentEmotions[recentEmotions.length - 1]}" repeatedly — choose the genuine nuance that fits THIS turn ("calm", "curious", "focused", "amused", "thinking", etc.) rather than repeating by default.`
        : '',
      avoidedJokes.length > 0
        ? `- Do NOT repeat or closely paraphrase these already-told jokes: ${avoidedJokes.join(' | ')}.`
        : '',
      recentTopics.length > 0
        ? `- Recent conversation threads you can casually callback to when relevant: ${recentTopics.join(', ')}.`
        : '',
      `- Also remember NEVER to start with: ${BANNED_CHATBOT_OPENERS.slice(0, 5).join(', ')}.`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  private extractTopicKeyword(text: string): string | null {
    const words = text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(
        (w) =>
          w.length > 4 &&
          !/^(about|hello|really|would|could|should|there|their|think|something|anything|please|thanks)$/.test(
            w
          )
      );
    return words[0] || null;
  }
}
