import {
  ExplainerActionType,
  ExplanationDepth,
  PresentationCard,
  PresentationPayload,
} from '../types';

export class ExplanationEngine {
  static buildDepthPrompt(params: {
    topic: string;
    targetDepth: ExplanationDepth;
    activeCard?: PresentationCard | null;
  }): string {
    const { topic, targetDepth, activeCard } = params;
    const focusClause = activeCard
      ? ` focusing specifically on "${activeCard.title}" within "${topic}"`
      : ` on "${topic}"`;

    if (targetDepth === 'quick') {
      return `Give me a concise Quick Overview explanation${focusClause} with clear core intuition and 2-3 high-impact takeaways.`;
    }
    if (targetDepth === 'deep') {
      return `Provide a Deep, structured teaching explanation${focusClause} covering context, foundational intuition, step-by-step breakdown, underlying causal mechanisms (why it works), a visual demonstration, a concrete real-world example, subtle trade-offs or limitations, and a concise synthesis.`;
    }
    return `Explain${focusClause} at Standard balanced depth with clear intuition, how it works step-by-step, underlying mechanism, key takeaways, and a practical example.`;
  }

  static buildActionPrompt(params: {
    action: ExplainerActionType;
    topic: string;
    card?: PresentationCard | null;
    stageTitle?: string;
  }): string {
    const { action, topic, card, stageTitle } = params;
    const target = stageTitle
      ? `stage "${stageTitle}" of "${topic}"`
      : card
      ? `"${card.title}" within "${topic}"`
      : `"${topic}"`;

    switch (action) {
      case 'deeper':
        return `Go deeper into ${target}, breaking down the underlying causal mechanism, technical reasoning, trade-offs, and practical implications.`;
      case 'simpler':
        return `Give me a simpler, intuitive explanation of ${target} in plain everyday language with an everyday analogy.`;
      case 'example':
        return `Show me a concrete real-world practical example of ${target} with specific inputs, actions, and outcomes.`;
      case 'how_it_works':
        return `Show me step-by-step how ${target} works, highlighting each stage, input, transformation, and output.`;
      case 'compare':
        return `Compare the main approaches, mechanisms, or trade-offs involved in ${target} side by side.`;
      case 'explain_diagram':
        return `Explain this diagram for ${target}, walking through how each connected node and pathway transforms the input into the outcome.`;
      case 'summarize':
        return `Summarize everything we covered on "${topic}" into key findings, mechanisms, and practical takeaways.`;
      default:
        return `Explain ${target} thoroughly with structured visual cards and clear teaching stages.`;
    }
  }

  static splitIntoSpokenSentences(text: string): string[] {
    const normalized = text.replace(/\r?\n+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!normalized) return [];
    const matches = normalized.match(/[^.!?]+[.!?]+["'”’)\]]*(?=\s+|$)|[^.!?]+$/g);
    if (!matches) return [normalized];

    const merged: string[] = [];
    for (const rawPart of matches) {
      const part = rawPart.trim();
      if (!part) continue;
      // Avoid tiny standalone abbreviations/initials (e.g. "U.S." or "e.g.") as isolated spoken turns
      if (merged.length > 0 && part.length < 10 && !/[!?]$/.test(part)) {
        merged[merged.length - 1] = `${merged[merged.length - 1]} ${part}`.trim();
      } else {
        merged.push(part);
      }
    }
    return merged.length > 0 ? merged : [normalized];
  }

  static extractTopicFromPayload(payload: PresentationPayload | null): string {
    return payload?.topic || payload?.title || 'this topic';
  }
}
