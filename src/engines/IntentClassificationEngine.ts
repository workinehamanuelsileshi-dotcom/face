import {
  IntentClassificationResult,
  PresentationMode,
  PresentationPayload,
  PresentationViewType,
} from '../types';

const DISMISS_PATTERNS = [
  /\b(close|exit|hide|end|stop|dismiss)\s+(the\s+)?(presentation|cards?|charts?|visuals?|view|research)\b/i,
  /\b(return|go back|back)\s+to\s+(normal\s+conversation|face[\s-]only|companion(\s+mode)?|chat|normal)\b/i,
  /\btalk about something else\b/i,
  /\bchange (the )?subject\b/i,
  /\bjust chat\b/i,
  /\bnever\s*mind\b/i,
];

const CASUAL_COMPANION_PATTERNS = [
  /^(hey|hi|hello|yo|good\s+(morning|afternoon|evening)|howdy|sup)\b/i,
  /\bhow are you\b/i,
  /\bhow('s| is) it going\b/i,
  /\bwhat('s| is) up\b/i,
  /\bwho are you\b/i,
  /\bthank(s| you)\b/i,
  /\bnice to meet you\b/i,
  /\bhow do you feel\b/i,
  /\bwhat do you think\b/i,
  /\btell me a joke\b/i,
];

const EXPLAIN_VISUAL_PATTERNS = [
  /\b(what does|explain|walk me through|break down|clarify|interpret|tell me about)\s+(this|that|the)\s+(chart|graph|table|card|diagram|timeline|map|number|numbers|stat|figure|data|slide|visual)\b/i,
  /\bwhat does this mean\b/i,
  /\bexplain this\b/i,
  /\bwhy is (that|this|it) (higher|lower|up|down|different)\b/i,
];

const DEPTH_DEEPER_PATTERNS = [
  /\b(go deeper|dive deeper|more detail|more details|elaborate|expand on|in depth|detailed breakdown)\b/i,
];

const DEPTH_SIMPLER_PATTERNS = [
  /\b(make it simpler|simplify|simpler|tl;?dr|eli5|short version|briefly|plain english|high level)\b/i,
];

const VIEW_SWITCH_MAP: Array<{ view: PresentationViewType; patterns: RegExp[] }> = [
  {
    view: 'sources',
    patterns: [
      /\b(show|list|view|open|what are)\s+(the\s+)?(sources|references|citations|links)\b/i,
      /\bwhere did (you|that) (get|come from)\b/i,
    ],
  },
  {
    view: 'statistics',
    patterns: [
      /\b(show|see|open|switch to)\s+(the\s+)?(numbers|stats|statistics|metrics|chart|graph|data)\b/i,
      /\bmarket statistics\b/i,
    ],
  },
  {
    view: 'comparison',
    patterns: [
      /\b(compare|comparison|side by side|versus|vs\.?)\b/i,
    ],
  },
  {
    view: 'timeline',
    patterns: [
      /\b(timeline|chronology|roadmap|milestones|over time|history of)\b/i,
    ],
  },
  {
    view: 'diagram',
    patterns: [
      /\b(diagram|architecture|workflow|flowchart|system map|how .* works step)\b/i,
    ],
  },
  {
    view: 'map',
    patterns: [
      /\b(map|geographic|geographically|regions?|countries|global distribution|where in the world)\b/i,
    ],
  },
];

const INTELLIGENCE_RESEARCH_PATTERNS = [
  /\b(research|investigate|deep dive|market intelligence|market analysis|business analysis|industry report)\b/i,
  /\b(latest|current|recent|2025|2026|real[\s-]world|live)\s+(data|news|market|statistics|stats|numbers|trends|report|market share|revenue|valuation)\b/i,
  /\b(compare|comparison|versus|vs\.?|benchmark)\b/i,
  /\b(statistics|market share|growth rate|forecast|projections?|revenue|market size|adoption rate|metrics)\b/i,
  /\b(chart|graph|table|timeline|diagram|visual demonstration|presentation|report|dashboard|infographic|breakdown)\b/i,
  /\b(pros and cons|strengths and weaknesses|competitors?|opportunities and risks)\b/i,
];

// Simple conceptual questions that should remain face-only unless visual demo is explicitly requested
const CONCEPTUAL_SIMPLE_PATTERN =
  /^(what is|define|who is|why is|how does|can you explain)\s+[a-z0-9\s,'"-]{2,60}\??$/i;

export class IntentClassificationEngine {
  static classify(params: {
    input: string;
    currentMode: PresentationMode;
    activePresentation: PresentationPayload | null;
    selectedCardId?: string | null;
    hasSelectedChartPoint?: boolean;
  }): IntentClassificationResult {
    const text = params.input.trim();
    const { currentMode, activePresentation, selectedCardId, hasSelectedChartPoint } = params;

    if (!text) {
      return {
        recommendedMode: currentMode,
        commandType: 'conversation',
        requiresRealWorldResearch: false,
        confidence: 1,
        reason: 'Empty input maintains current state.',
      };
    }

    // 1. Explicit dismissal or return to companion mode
    if (DISMISS_PATTERNS.some((p) => p.test(text))) {
      return {
        recommendedMode: 'companion',
        commandType: 'dismiss_presentation',
        requiresRealWorldResearch: false,
        confidence: 0.98,
        reason: 'User explicitly requested closing presentation or switching topics.',
      };
    }

    // 2. Active Intelligence Mode contextual commands
    if (currentMode === 'intelligence' && activePresentation) {
      // Explain visual element / chart / selected card
      if (
        EXPLAIN_VISUAL_PATTERNS.some((p) => p.test(text)) ||
        ((hasSelectedChartPoint || selectedCardId) &&
          /\b(explain|what|why|mean|detail|this|that)\b/i.test(text) &&
          !INTELLIGENCE_RESEARCH_PATTERNS.some((p) => p.test(text)))
      ) {
        return {
          recommendedMode: 'intelligence',
          commandType: 'explain_visual',
          referencedCardId: selectedCardId || undefined,
          requiresRealWorldResearch: false,
          confidence: 0.94,
          reason: 'User is asking about the currently displayed visual or card.',
        };
      }

      // Depth adjustment
      if (DEPTH_DEEPER_PATTERNS.some((p) => p.test(text))) {
        return {
          recommendedMode: 'intelligence',
          commandType: 'depth_adjust',
          depthDirection: 'deeper',
          referencedCardId: selectedCardId || undefined,
          requiresRealWorldResearch: /\b(latest|current|research|data|sources)\b/i.test(text),
          confidence: 0.92,
          reason: 'User asked to go deeper on the active presentation.',
        };
      }
      if (DEPTH_SIMPLER_PATTERNS.some((p) => p.test(text))) {
        return {
          recommendedMode: 'intelligence',
          commandType: 'depth_adjust',
          depthDirection: 'simpler',
          referencedCardId: selectedCardId || undefined,
          requiresRealWorldResearch: false,
          confidence: 0.92,
          reason: 'User asked to simplify the active presentation.',
        };
      }

      // Explicit view switches inside Intelligence Mode
      for (const item of VIEW_SWITCH_MAP) {
        if (item.patterns.some((p) => p.test(text))) {
          const viewExists = activePresentation.availableViews.includes(item.view);
          if (viewExists || item.view === 'sources') {
            return {
              recommendedMode: 'intelligence',
              commandType: item.view === 'sources' ? 'show_sources' : 'switch_view',
              requestedView: item.view,
              requiresRealWorldResearch: false,
              confidence: 0.9,
              reason: `User requested ${item.view} view inside active presentation.`,
            };
          }
          // Requested a visual view that requires generating fresh structured data (e.g. "Compare these companies")
          return {
            recommendedMode: 'intelligence',
            commandType: 'intelligence_request',
            requestedView: item.view,
            requiresRealWorldResearch: true,
            confidence: 0.88,
            reason: `User requested ${item.view} formatting not yet in the active deck.`,
          };
        }
      }
    }

    // 3. Casual greeting or personal companion turn
    if (CASUAL_COMPANION_PATTERNS.some((p) => p.test(text)) && text.split(/\s+/).length <= 14) {
      return {
        recommendedMode: 'companion',
        commandType: currentMode === 'intelligence' ? 'subject_change' : 'conversation',
        requiresRealWorldResearch: false,
        confidence: 0.95,
        reason: 'Casual greeting or personal conversation is best in face-only mode.',
      };
    }

    // 4. Intelligence / research / comparative / data-driven request
    const matchedIntel = INTELLIGENCE_RESEARCH_PATTERNS.some((p) => p.test(text));
    if (matchedIntel) {
      let requestedView: PresentationViewType = 'overview';
      for (const item of VIEW_SWITCH_MAP) {
        if (item.patterns.some((p) => p.test(text))) {
          requestedView = item.view;
          break;
        }
      }

      return {
        recommendedMode: 'intelligence',
        commandType: 'intelligence_request',
        requestedView,
        requiresRealWorldResearch:
          /\b(research|latest|current|recent|market|statistics|stats|compare|companies|trends|report|news|2025|2026|data|map)\b/i.test(
            text
          ),
        confidence: 0.93,
        reason: 'Request benefits from structured spatial intelligence, real-world research, or visual comparison.',
      };
    }

    // 5. Simple conceptual questions ("What is artificial intelligence?") -> Companion Mode
    if (CONCEPTUAL_SIMPLE_PATTERN.test(text) && !/\b(visual|chart|compare|statistics|diagram|timeline|map)\b/i.test(text)) {
      return {
        recommendedMode: 'companion',
        commandType: currentMode === 'intelligence' ? 'subject_change' : 'conversation',
        requiresRealWorldResearch: false,
        confidence: 0.9,
        reason: 'Conceptual question without request for visual evidence stays in face-only companion mode.',
      };
    }

    // 6. Default: stay in current mode if conversational follow-up on topic, else companion
    if (currentMode === 'intelligence' && activePresentation) {
      const topicWords = activePresentation.topic
        .toLowerCase()
        .split(/\W+/)
        .filter((w) => w.length > 3);
      const overlapsTopic = topicWords.some((w) => text.toLowerCase().includes(w));
      if (overlapsTopic || text.length < 90) {
        return {
          recommendedMode: 'intelligence',
          commandType: 'explain_visual',
          referencedCardId: selectedCardId || undefined,
          requiresRealWorldResearch: false,
          confidence: 0.72,
          reason: 'Follow-up remains within active spatial intelligence context.',
        };
      }
      return {
        recommendedMode: 'companion',
        commandType: 'subject_change',
        requiresRealWorldResearch: false,
        confidence: 0.75,
        reason: 'Unrelated general topic returns gracefully to face-only companion mode.',
      };
    }

    return {
      recommendedMode: 'companion',
      commandType: 'conversation',
      requiresRealWorldResearch: false,
      confidence: 0.85,
      reason: 'General dialogue uses face-only companion mode.',
    };
  }
}
