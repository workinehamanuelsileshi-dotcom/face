import { CompanionPersonalityContext, Message } from '../types';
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

/**
 * Maintains Face AI's coherent close-up conversational personality, tracking recent
 * phrasing, topics, and jokes so conversations stay natural, varied, and human-like.
 */
export class CompanionPersonalityEngine {
  private humorEngine = new ConversationalHumorEngine();
  private recentOpeners: string[] = [];
  private recentTopics: string[] = [];
  private turnCount = 0;

  prepareTurnContext(
    userInput: string,
    messages: Message[]
  ): {
    personalityContext: CompanionPersonalityContext;
    humorAssessment: HumorAssessment;
  } {
    this.turnCount += 1;
    const recentTurns = messages.slice(-6).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    const userMoodHint = EmotionContextInterpreter.inferUserMood(userInput);
    const humorAssessment = this.humorEngine.assessTurn(userInput, recentTurns);

    const topicCandidate = this.extractTopicKeyword(userInput);
    if (topicCandidate && !this.recentTopics.includes(topicCandidate)) {
      this.recentTopics.push(topicCandidate);
      if (this.recentTopics.length > 6) this.recentTopics.shift();
    }

    return {
      personalityContext: {
        userMoodHint,
        humorAppropriate: humorAssessment.shouldUseHumor,
        recentOpeners: [...this.recentOpeners],
        recentJokeIds: this.humorEngine.getUsedFingerprints(),
        recentTopics: [...this.recentTopics],
        turnCount: this.turnCount,
      },
      humorAssessment,
    };
  }

  recordAssistantReply(replyText: string, wasHumorTurn: boolean): void {
    const clean = replyText.trim();
    if (!clean) return;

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
   * Builds the shared server-side prompt block for natural human-like conversation.
   */
  static buildServerPersonalityPrompt(ctx?: Partial<CompanionPersonalityContext> | null): string {
    const mood = ctx?.userMoodHint || 'neutral';
    const humorAllowed = ctx?.humorAppropriate !== false && mood !== 'serious';
    const avoidedOpeners = Array.isArray(ctx?.recentOpeners) ? ctx.recentOpeners.slice(-5) : [];
    const avoidedJokes = Array.isArray(ctx?.recentJokeIds) ? ctx.recentJokeIds.slice(-6) : [];
    const recentTopics = Array.isArray(ctx?.recentTopics) ? ctx.recentTopics.slice(-4) : [];

    return [
      'PERSONALITY & CONVERSATION STYLE:',
      '- You are FACE AI, a sharp, warm, genuinely curious, emotionally perceptive companion talking face-to-face with a friend — NEVER a customer-service chatbot.',
      '- Speak naturally with contractions, varied sentence rhythm, and real personality. Match length to the moment: a crisp 1-sentence reaction for a quick remark, or 2-3 natural conversational sentences when sharing a thought.',
      '- Strictly avoid robotic assistant clichés. Never start with "Hello, how can I help?", "That\'s a great question", "Certainly", "I\'d be happy to help", or "As an AI".',
      '- Never repeat the user\'s question back to them. Do NOT tack on generic closers like "Let me know if you need anything else!" or force a follow-up question at the end of every reply.',
      mood === 'serious'
        ? '- The user sounds serious, stressed, or dealing with something tough: drop humor completely, listen warmly, respond calmly and thoughtfully without toxic positivity.'
        : mood === 'excited'
        ? '- The user is sharing something exciting or good news: match their genuine energy naturally without sounding over-scripted.'
        : mood === 'confused'
        ? '- The user seems confused or stuck: gently clarify in plain, friendly everyday words without sounding condescending.'
        : humorAllowed
        ? '- Light natural wit, dry humor, playful observations, or a crisp joke (setup sentence then punchline sentence) fit naturally here when relevant — keep teasing gentle and never repetitive or corny.'
        : '- Keep a warm, grounded, observant conversational tone.',
      avoidedOpeners.length > 0
        ? `- Do NOT reuse these recent opening phrases: ${avoidedOpeners.join(' | ')}.`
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
