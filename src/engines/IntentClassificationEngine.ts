import {
  ExplanationDepth,
  IntentClassificationResult,
  PresentationLayoutType,
  PresentationMode,
  PresentationPayload,
  PresentationViewType,
} from '../types';

const DISMISS_PATTERNS = [
  /\b(close|exit|hide|end|stop|dismiss)\s+(the\s+)?(presentation|explainer|cards?|charts?|visuals?|view|research|news|articles?)\b/i,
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

const RESUME_EXPLAINER_PATTERNS = [
  /\b(resume|continue|keep going|carry on|pick up)\b/i,
];

const EXPLAINER_ACTIVATION_PATTERNS = [
  /\b(explain|walk me through|break down|teach me|help me understand|clarify|demystify)\b/i,
  /\bhow (does|do|did|is|are)\s+.{3,80}\s+(work|works|working|built|function|happen|formed|made)\b/i,
  /\bshow me how\b/i,
  /\bwhy (does|do|did|is|are)\s+.{4,80}\b/i,
  /\bwhat (causes|is behind|happens when|is the difference between)\b/i,
];

const EXPLAIN_VISUAL_PATTERNS = [
  /\b(what does|explain|walk me through|break down|clarify|interpret|tell me about|summarize)\s+(this|that|the)\s+(chart|graph|knowledge\s+graph|table|card|diagram|timeline|map|number|numbers|stat|figure|data|slide|visual|article|headline|story|news|stage|step|concept|entity|relationship|part|component|simulation|document|file)\b/i,
  /\bwhat does this mean\b/i,
  /\bexplain (this|that)( specific)?( part| step| stage| component| concept| relationship)?\b/i,
  /\bwhy is (that|this|it) (higher|lower|up|down|different)\b/i,
];

const DEPTH_DEEPER_PATTERNS = [
  /\b(go deeper|dive deeper|more deeply|more detail|more details|deep dive|elaborate|expand on|in depth|detailed breakdown|full explanation|full article|full presentation|show more)\b/i,
  /\bgo deeper into (this|that)( part| card| section| step| stage| component| concept)?\b/i,
];

const DEPTH_SIMPLER_PATTERNS = [
  /\b(make it simpler|simplify|simpler explanation|simpler|quick overview|quick summary|tl;?dr|eli5|short version|briefly|plain english|high level)\b/i,
];

const EXAMPLE_REQUEST_PATTERNS = [
  /\b(give me an example|show me an example|real[- ]world example|for example|practical example|show an example|concrete example)\b/i,
];

const HOW_IT_WORKS_PATTERNS = [
  /\b(show me how it works|how does it work|step by step|step-by-step|process flow|mechanism|architecture)\b/i,
];

const EXPLAIN_DIAGRAM_PATTERNS = [
  /\b(explain|walk me through|break down|describe)\s+(this|that|the)\s+(diagram|flowchart|architecture|3d model|model|stages)\b/i,
];

const SUMMARIZE_PATTERNS = [
  /\b(summarize everything|summarize all|summarize this|give me a summary of everything|wrap up|key takeaways overall)\b/i,
];

const NEWS_REQUEST_PATTERNS = [
  /\b(latest|breaking|today'?s|recent|current|top)\s+(news|headlines|developments|stories|updates)\b/i,
  /\bnews\s+(about|on|regarding|in|for|around)\b/i,
  /\bwhat('s| is)\s+(happening|new|going on)\s+(in|with)\b/i,
  /\b(show|read|open|explain)\s+(me\s+)?(the\s+)?(news|article|story|headline)\b/i,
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
    view: 'explainer',
    patterns: [
      /\b(show|open|switch to)\s+(the\s+)?(explainer|explanation|visual guide)\b/i,
    ],
  },
  {
    view: 'knowledge_graph',
    patterns: [
      /\b(show|open|switch to|view)\s+(the\s+)?(knowledge\s+graph|concept\s+graph|concept\s+map|network\s+graph|relationships?)\b/i,
    ],
  },
  {
    view: 'news',
    patterns: [
      /\b(show|open|view|switch to)\s+(the\s+)?(news|articles?|headlines?|stories)\b/i,
      /\bnews\s+(about|on)\b/i,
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
    patterns: [/\b(compare|comparison|side by side|versus|vs\.?)\b/i],
  },
  {
    view: 'timeline',
    patterns: [/\b(timeline|chronology|roadmap|milestones|over time|history of)\b/i],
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
  /\b(latest|current|recent|2025|2026|real[\s-]world|live)\s+(data|news|market|statistics|stats|numbers|trends|report|market share|revenue|valuation|headlines)\b/i,
  /\b(compare|comparison|versus|vs\.?|benchmark)\b/i,
  /\b(statistics|market share|growth rate|forecast|projections?|revenue|market size|adoption rate|metrics)\b/i,
  /\b(chart|graph|table|timeline|diagram|visual demonstration|presentation|full presentation|report|dashboard|infographic|breakdown)\b/i,
  /\b(pros and cons|strengths and weaknesses|competitors?|opportunities and risks)\b/i,
  ...NEWS_REQUEST_PATTERNS,
];

const REAL_WORLD_GROUNDING_HINT =
  /\b(research|latest|current|recent|market|statistics|stats|compare|companies|trends|report|news|2024|2025|2026|data|map|headlines|industry|science|discoveries|policy|economy|clinical|evidence)\b/i;

// Ultra-short trivial glossary phrases stay in companion unless Explainer mode is explicitly active or user asks "explain"
const ULTRA_SIMPLE_DEFINITION_PATTERN = /^(define|who is)\s+[a-z0-9\s,'"-]{2,40}\??$/i;

export class IntentClassificationEngine {
  static classify(params: {
    input: string;
    currentMode: PresentationMode;
    activePresentation: PresentationPayload | null;
    selectedCardId?: string | null;
    hasSelectedChartPoint?: boolean;
    explainerModeEnabled?: boolean;
    explanationDepth?: ExplanationDepth;
    hasAttachment?: boolean;
    isPausedForReading?: boolean;
  }): IntentClassificationResult {
    const text = params.input.trim();
    const {
      currentMode,
      activePresentation,
      selectedCardId,
      hasSelectedChartPoint,
      explainerModeEnabled = false,
      explanationDepth = 'standard',
      hasAttachment = false,
      isPausedForReading = false,
    } = params;

    if (!text && !hasAttachment) {
      return {
        recommendedMode: currentMode,
        commandType: 'conversation',
        requiresRealWorldResearch: false,
        confidence: 1,
        reason: 'Empty input maintains current state.',
      };
    }

    // 1. Explicit dismissal or return to close-up companion mode
    if (DISMISS_PATTERNS.some((p) => p.test(text))) {
      return {
        recommendedMode: 'companion',
        commandType: 'dismiss_presentation',
        requiresRealWorldResearch: false,
        confidence: 0.98,
        reason: 'User explicitly requested returning to close-up conversation.',
      };
    }

    const isNewsRequest = NEWS_REQUEST_PATTERNS.some((p) => p.test(text));
    const isExplainerCurrentlyActive =
      explainerModeEnabled || activePresentation?.layoutType === 'explainer';

    // 2. Resume paused explanation
    if (
      (isPausedForReading || isExplainerCurrentlyActive) &&
      RESUME_EXPLAINER_PATTERNS.some((p) => p.test(text)) &&
      text.split(/\s+/).length <= 8
    ) {
      return {
        recommendedMode: 'intelligence',
        commandType: 'explain_visual',
        preferredLayout: 'explainer',
        requestedView: 'explainer',
        isExplainerRequest: true,
        explainerAction: 'resume',
        requestedDepth: explanationDepth,
        requiresRealWorldResearch: false,
        confidence: 0.95,
        reason: 'User requested resuming the paused explanation.',
      };
    }

    // 3. Document / File attachment explanation
    if (hasAttachment) {
      return {
        recommendedMode: 'intelligence',
        commandType: 'intelligence_request',
        preferredLayout: 'explainer',
        requestedView: 'explainer',
        isExplainerRequest: true,
        explainerAction: 'activate',
        requestedDepth: DEPTH_DEEPER_PATTERNS.some((p) => p.test(text))
          ? 'deep'
          : DEPTH_SIMPLER_PATTERNS.some((p) => p.test(text))
          ? 'quick'
          : explanationDepth,
        requiresRealWorldResearch: false,
        confidence: 0.97,
        reason: 'Attached document or image should be broken down visually in Explainer mode.',
      };
    }

    // 4. Active Intelligence / Explainer contextual commands
    if (currentMode === 'intelligence' && activePresentation) {
      if (SUMMARIZE_PATTERNS.some((p) => p.test(text))) {
        return {
          recommendedMode: 'intelligence',
          commandType: 'explain_visual',
          preferredLayout: 'explainer',
          requestedView: 'explainer',
          isExplainerRequest: true,
          explainerAction: 'summarize',
          requestedDepth: 'standard',
          requiresRealWorldResearch: false,
          confidence: 0.95,
          reason: 'User asked to summarize the active presentation or explanation.',
        };
      }

      if (EXPLAIN_DIAGRAM_PATTERNS.some((p) => p.test(text))) {
        return {
          recommendedMode: 'intelligence',
          commandType: 'explain_visual',
          preferredLayout: 'explainer',
          requestedView: activePresentation.diagram?.length ? 'diagram' : 'explainer',
          isExplainerRequest: true,
          explainerAction: 'explain_diagram',
          requestedDepth: explanationDepth,
          referencedCardId: selectedCardId || undefined,
          requiresRealWorldResearch: false,
          confidence: 0.95,
          reason: 'User asked for an explanation of the diagram or visual stages.',
        };
      }

      if (EXAMPLE_REQUEST_PATTERNS.some((p) => p.test(text))) {
        return {
          recommendedMode: 'intelligence',
          commandType: 'explain_visual',
          preferredLayout: 'explainer',
          requestedView: activePresentation.availableViews.includes('explainer')
            ? 'explainer'
            : activePresentation.activeView,
          isExplainerRequest: true,
          explainerAction: 'example',
          requestedDepth: explanationDepth,
          referencedCardId: selectedCardId || undefined,
          requiresRealWorldResearch: false,
          confidence: 0.94,
          reason: 'User asked for a real-world practical example.',
        };
      }

      if (HOW_IT_WORKS_PATTERNS.some((p) => p.test(text))) {
        return {
          recommendedMode: 'intelligence',
          commandType: 'depth_adjust',
          depthDirection: 'deeper',
          preferredLayout: 'explainer',
          requestedView: activePresentation.diagram?.length ? 'diagram' : 'explainer',
          isExplainerRequest: true,
          explainerAction: 'how_it_works',
          requestedDepth: explanationDepth === 'quick' ? 'standard' : explanationDepth,
          referencedCardId: selectedCardId || undefined,
          requiresRealWorldResearch: false,
          confidence: 0.93,
          reason: 'User asked to see how it works step by step.',
        };
      }

      if (DEPTH_DEEPER_PATTERNS.some((p) => p.test(text))) {
        return {
          recommendedMode: 'intelligence',
          commandType: 'depth_adjust',
          depthDirection: 'deeper',
          preferredLayout: 'explainer',
          isExplainerRequest: true,
          explainerAction: 'deeper',
          requestedDepth: 'deep',
          referencedCardId: selectedCardId || undefined,
          requiresRealWorldResearch: /\b(latest|current|research|data|sources|news|evidence)\b/i.test(text),
          confidence: 0.94,
          reason: 'User asked to explain in deeper technical/analytical detail.',
        };
      }

      if (DEPTH_SIMPLER_PATTERNS.some((p) => p.test(text))) {
        return {
          recommendedMode: 'intelligence',
          commandType: 'depth_adjust',
          depthDirection: 'simpler',
          preferredLayout: 'explainer',
          isExplainerRequest: true,
          explainerAction: 'simpler',
          requestedDepth: 'quick',
          referencedCardId: selectedCardId || undefined,
          requiresRealWorldResearch: false,
          confidence: 0.94,
          reason: 'User asked for a simpler, clearer overview.',
        };
      }

      if (
        EXPLAIN_VISUAL_PATTERNS.some((p) => p.test(text)) ||
        ((hasSelectedChartPoint || selectedCardId) &&
          /\b(explain|what|why|mean|detail|this|that|article|part|step)\b/i.test(text) &&
          !INTELLIGENCE_RESEARCH_PATTERNS.some((p) => p.test(text)))
      ) {
        return {
          recommendedMode: 'intelligence',
          commandType: 'explain_visual',
          preferredLayout: 'explainer',
          isExplainerRequest: true,
          explainerAction: 'activate',
          requestedDepth: explanationDepth,
          referencedCardId: selectedCardId || undefined,
          requiresRealWorldResearch: false,
          confidence: 0.94,
          reason: 'User wants a focused visual explanation of the active card, article, or chart.',
        };
      }

      for (const item of VIEW_SWITCH_MAP) {
        if (item.patterns.some((p) => p.test(text))) {
          const viewExists = activePresentation.availableViews.includes(item.view);
          if (viewExists || item.view === 'sources') {
            return {
              recommendedMode: 'intelligence',
              commandType: item.view === 'sources' ? 'show_sources' : 'switch_view',
              requestedView: item.view,
              isExplainerRequest: item.view === 'explainer' || isExplainerCurrentlyActive,
              requiresRealWorldResearch: false,
              confidence: 0.9,
              reason: `User requested ${item.view} view inside active presentation.`,
            };
          }
          return {
            recommendedMode: 'intelligence',
            commandType: 'intelligence_request',
            requestedView: item.view,
            preferredLayout:
              item.view === 'news'
                ? 'news'
                : item.view === 'comparison'
                ? 'comparison'
                : item.view === 'explainer'
                ? 'explainer'
                : 'research',
            isExplainerRequest: item.view === 'explainer' || isExplainerCurrentlyActive,
            requestedDepth: explanationDepth,
            requiresRealWorldResearch: true,
            confidence: 0.88,
            reason: `User requested ${item.view} view not yet generated.`,
          };
        }
      }
    }

    // 5. Casual greeting or personal companion dialogue (always close-up companion)
    if (CASUAL_COMPANION_PATTERNS.some((p) => p.test(text)) && text.split(/\s+/).length <= 14) {
      return {
        recommendedMode: 'companion',
        commandType: currentMode === 'intelligence' ? 'subject_change' : 'conversation',
        requiresRealWorldResearch: false,
        confidence: 0.95,
        reason: 'Casual greeting or personal conversation belongs in face-only close-up mode.',
      };
    }

    // 6. Explicit News request stays editorial News Layout
    if (isNewsRequest) {
      return {
        recommendedMode: 'intelligence',
        commandType: 'intelligence_request',
        requestedView: 'news',
        preferredLayout: 'news',
        requiresRealWorldResearch: true,
        confidence: 0.96,
        reason: 'News query requires live-grounded editorial presentation.',
      };
    }

    // 7. Explicit Intelligent Explainer activation (voice "Explain this", "How does X work", "Compare X and Y", or Explainer toggle active)
    const matchedExplainerPrompt =
      EXPLAINER_ACTIVATION_PATTERNS.some((p) => p.test(text)) ||
      EXPLAIN_VISUAL_PATTERNS.some((p) => p.test(text)) ||
      EXPLAIN_DIAGRAM_PATTERNS.some((p) => p.test(text)) ||
      SUMMARIZE_PATTERNS.some((p) => p.test(text)) ||
      EXAMPLE_REQUEST_PATTERNS.some((p) => p.test(text)) ||
      HOW_IT_WORKS_PATTERNS.some((p) => p.test(text));

    const matchedComparisonInExplainer =
      /\b(compare|versus|vs\.?|difference between)\b/i.test(text);

    if (
      explainerModeEnabled ||
      matchedExplainerPrompt ||
      (matchedComparisonInExplainer && /\b(concepts?|ideas?|methods?|how)\b/i.test(text))
    ) {
      const requestedDepth: ExplanationDepth = DEPTH_DEEPER_PATTERNS.some((p) => p.test(text))
        ? 'deep'
        : DEPTH_SIMPLER_PATTERNS.some((p) => p.test(text))
        ? 'quick'
        : explanationDepth;

      const explainerAction = SUMMARIZE_PATTERNS.some((p) => p.test(text))
        ? 'summarize'
        : EXPLAIN_DIAGRAM_PATTERNS.some((p) => p.test(text))
        ? 'explain_diagram'
        : EXAMPLE_REQUEST_PATTERNS.some((p) => p.test(text))
        ? 'example'
        : HOW_IT_WORKS_PATTERNS.some((p) => p.test(text))
        ? 'how_it_works'
        : matchedComparisonInExplainer
        ? 'compare'
        : DEPTH_DEEPER_PATTERNS.some((p) => p.test(text))
        ? 'deeper'
        : DEPTH_SIMPLER_PATTERNS.some((p) => p.test(text))
        ? 'simpler'
        : 'activate';

      return {
        recommendedMode: 'intelligence',
        commandType:
          currentMode === 'intelligence' && EXPLAIN_VISUAL_PATTERNS.some((p) => p.test(text))
            ? 'explain_visual'
            : 'intelligence_request',
        requestedView:
          explainerAction === 'explain_diagram' && activePresentation?.diagram?.length
            ? 'diagram'
            : 'explainer',
        preferredLayout: 'explainer',
        isExplainerRequest: true,
        explainerAction,
        requestedDepth,
        requiresRealWorldResearch: REAL_WORLD_GROUNDING_HINT.test(text),
        confidence: 0.95,
        reason: 'Explainer request activates structured interactive visual teaching stage.',
      };
    }

    // 8. General Intelligence / Research / Comparative / Data-Driven request
    const matchedIntel = INTELLIGENCE_RESEARCH_PATTERNS.some((p) => p.test(text));
    if (matchedIntel) {
      let requestedView: PresentationViewType = 'overview';
      for (const item of VIEW_SWITCH_MAP) {
        if (item.patterns.some((p) => p.test(text))) {
          requestedView = item.view;
          break;
        }
      }

      let preferredLayout: PresentationLayoutType = 'research';
      if (requestedView === 'comparison') {
        preferredLayout = 'comparison';
      } else if (requestedView === 'statistics') {
        preferredLayout = 'data';
      } else if (requestedView === 'explainer' || requestedView === 'diagram') {
        preferredLayout = 'explainer';
      }

      return {
        recommendedMode: 'intelligence',
        commandType: 'intelligence_request',
        requestedView,
        preferredLayout,
        requiresRealWorldResearch: REAL_WORLD_GROUNDING_HINT.test(text),
        confidence: 0.94,
        reason: 'Request benefits from structured spatial intelligence or comparative analysis.',
      };
    }

    // 9. Very short trivial lookup without visual/explanation intent
    if (
      ULTRA_SIMPLE_DEFINITION_PATTERN.test(text) &&
      !/\b(visual|chart|compare|statistics|diagram|timeline|map|news|article|presentation|explain|how)\b/i.test(
        text
      )
    ) {
      return {
        recommendedMode: 'companion',
        commandType: currentMode === 'intelligence' ? 'subject_change' : 'conversation',
        requiresRealWorldResearch: false,
        confidence: 0.88,
        reason: 'Ultra-short definition uses face-only companion mode.',
      };
    }

    // 10. Contextual follow-up or return to companion
    if (currentMode === 'intelligence' && activePresentation) {
      const topicWords = activePresentation.topic
        .toLowerCase()
        .split(/\W+/)
        .filter((w) => w.length > 3);
      const overlapsTopic = topicWords.some((w) => text.toLowerCase().includes(w));
      if (overlapsTopic || text.length < 95) {
        return {
          recommendedMode: 'intelligence',
          commandType: 'explain_visual',
          preferredLayout: activePresentation.layoutType || 'explainer',
          isExplainerRequest: isExplainerCurrentlyActive,
          requestedDepth: explanationDepth,
          referencedCardId: selectedCardId || undefined,
          requiresRealWorldResearch: false,
          confidence: 0.78,
          reason: 'Follow-up relates to active spatial intelligence or explainer session.',
        };
      }
      return {
        recommendedMode: 'companion',
        commandType: 'subject_change',
        requiresRealWorldResearch: false,
        confidence: 0.75,
        reason: 'New unrelated topic returns to face-only companion mode.',
      };
    }

    return {
      recommendedMode: 'companion',
      commandType: 'conversation',
      requiresRealWorldResearch: false,
      confidence: 0.85,
      reason: 'General dialogue stays in face-only companion mode.',
    };
  }
}
