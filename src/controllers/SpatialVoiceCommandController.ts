import {
  PresentationPayload,
  PresentationViewType,
  SpatialSceneCommand,
  SpatialSelectionInfo,
} from '../types';

export interface SpatialVoiceResolution {
  handledLocally: boolean;
  needsClarification?: boolean;
  clarificationAction?: 'isolate' | 'hide' | 'focus';
  clarificationOptions?: string[];
  sceneCommand?: Omit<SpatialSceneCommand, 'nonce'>;
  simulationUpdate?: { paramId: string; value: number };
  spokenAck?: string;
  rewrittenPrompt?: string;
  selectCardId?: string;
  selectChartPointIndex?: number;
  switchToView?: PresentationViewType;
}

interface SceneCandidate {
  id: string;
  label: string;
  searchTokens: string[];
  kind: 'component' | 'graph_node' | 'diagram_node' | 'chart_bar' | 'card';
  preferredView?: PresentationViewType;
  cardId?: string;
  chartPointIndex?: number;
}

const ORDINAL_MAP: Record<string, number> = {
  first: 0,
  '1st': 0,
  one: 0,
  second: 1,
  '2nd': 1,
  two: 1,
  third: 2,
  '3rd': 2,
  three: 2,
  fourth: 3,
  '4th': 3,
  four: 3,
  fifth: 4,
  '5th': 4,
  five: 4,
};

function collectSceneCandidates(
  presentation: PresentationPayload | null
): SceneCandidate[] {
  if (!presentation) return [];
  const candidates: SceneCandidate[] = [];
  const seen = new Set<string>();

  const pushCandidate = (c: SceneCandidate) => {
    if (!c.id || !c.label || seen.has(c.id)) return;
    seen.add(c.id);
    candidates.push(c);
  };

  presentation.spatialScene?.components?.forEach((comp) => {
    pushCandidate({
      id: comp.id || comp.partKey,
      label: comp.name,
      searchTokens: [comp.name, comp.role, comp.category || '', comp.partKey]
        .filter(Boolean)
        .map((s) => s.toLowerCase()),
      kind: 'component',
      preferredView: presentation.availableViews.includes('explainer')
        ? 'explainer'
        : undefined,
    });
  });

  presentation.knowledgeGraph?.entities?.forEach((ent) => {
    pushCandidate({
      id: ent.id,
      label: ent.name,
      searchTokens: [ent.name, ent.category]
        .filter(Boolean)
        .map((s) => s.toLowerCase()),
      kind: 'graph_node',
      preferredView: presentation.availableViews.includes('knowledge_graph')
        ? 'knowledge_graph'
        : undefined,
    });
  });

  presentation.diagram?.forEach((node) => {
    pushCandidate({
      id: node.id,
      label: node.label,
      searchTokens: [node.label, node.role].filter(Boolean).map((s) => s.toLowerCase()),
      kind: 'diagram_node',
      preferredView: presentation.availableViews.includes('diagram')
        ? 'diagram'
        : undefined,
    });
  });

  presentation.chart?.data?.forEach((pt, idx) => {
    pushCandidate({
      id: pt.id,
      label: pt.label,
      searchTokens: [pt.label, pt.group || ''].filter(Boolean).map((s) => s.toLowerCase()),
      kind: 'chart_bar',
      preferredView: presentation.availableViews.includes('statistics')
        ? 'statistics'
        : undefined,
      chartPointIndex: idx,
    });
  });

  presentation.cards?.forEach((card) => {
    pushCandidate({
      id: card.id,
      label: card.title,
      searchTokens: [card.title, card.subtitle || '', card.kind]
        .filter(Boolean)
        .map((s) => s.toLowerCase()),
      kind: 'card',
      cardId: card.id,
    });
  });

  return candidates;
}

function deduplicateByLabel(items: SceneCandidate[]): SceneCandidate[] {
  const uniqueByLabel = new Map<string, SceneCandidate>();
  for (const item of items) {
    const key = item.label.toLowerCase();
    if (!uniqueByLabel.has(key)) {
      uniqueByLabel.set(key, item);
    }
  }
  return Array.from(uniqueByLabel.values());
}

function findMatchingCandidates(
  rawQuery: string,
  presentation: PresentationPayload | null
): SceneCandidate[] {
  const cleaned = rawQuery
    .toLowerCase()
    .replace(/^(the|this|that|a|an)\s+/i, '')
    .replace(/\b(panel|card|part|component|node|object|element|item|concept)\b$/i, '')
    .trim();
  if (!cleaned || cleaned.length < 2) return [];

  const all = collectSceneCandidates(presentation);

  // Exact match first (deduplicated by label, preferring 3D component over duplicate graph/card labels)
  const exact = all.filter((c) =>
    c.searchTokens.some((tok) => tok === cleaned || c.label.toLowerCase() === cleaned)
  );
  if (exact.length > 0) return deduplicateByLabel(exact);

  // Substring or multi-token overlap
  const queryWords = cleaned.split(/\s+/).filter((w) => w.length >= 3);
  const scored: Array<{ candidate: SceneCandidate; score: number }> = [];

  for (const c of all) {
    let best = 0;
    for (const tok of c.searchTokens) {
      if (tok.includes(cleaned) || cleaned.includes(tok)) {
        best = Math.max(best, tok === cleaned ? 10 : 5);
      } else if (queryWords.length > 0) {
        const hits = queryWords.filter((w) => tok.includes(w)).length;
        if (hits > 0) {
          best = Math.max(best, hits);
        }
      }
    }
    if (best > 0) {
      scored.push({ candidate: c, score: best });
    }
  }

  if (scored.length === 0) return [];
  scored.sort((a, b) => b.score - a.score);
  const topScore = scored[0].score;
  const top = scored.filter((s) => s.score === topScore).map((s) => s.candidate);

  return deduplicateByLabel(top);
}

function resolveSimulationAdjustment(
  text: string,
  presentation: PresentationPayload,
  currentValues?: Record<string, number>
): SpatialVoiceResolution | null {
  const simParams = presentation.spatialScene?.simulationParameters;
  if (!simParams || simParams.length === 0) return null;

  const setMatch = text.match(
    /\b(?:set|change|adjust|move)\s+(?:the\s+)?(.+?)\s+(?:to|at)\s+(-?\d+(?:\.\d+)?)\b/i
  );
  const incMatch = text.match(
    /\b(?:increase|raise|turn\s+up|boost|higher|more)\s+(?:the\s+)?(.+?)(?:[.?!]|$)/i
  );
  const decMatch = text.match(
    /\b(?:decrease|lower|reduce|turn\s+down|slow\s+down|less)\s+(?:the\s+)?(.+?)(?:[.?!]|$)/i
  );

  const rawParamQuery = (setMatch?.[1] || incMatch?.[1] || decMatch?.[1] || '')
    .toLowerCase()
    .replace(/\b(parameter|slider|value|setting|control)\b/g, '')
    .trim();
  if (!setMatch && !incMatch && !decMatch) return null;

  const queryWords = rawParamQuery.split(/\s+/).filter((w) => w.length >= 2);
  let matched = simParams.find((p) => {
    const labelLower = p.label.toLowerCase();
    const idLower = p.id.toLowerCase().replace(/_/g, ' ');
    if (
      rawParamQuery &&
      (labelLower.includes(rawParamQuery) ||
        rawParamQuery.includes(labelLower) ||
        idLower.includes(rawParamQuery))
    ) {
      return true;
    }
    return queryWords.some((w) => labelLower.includes(w) || idLower.includes(w));
  });

  if (
    !matched &&
    simParams.length === 1 &&
    /\b(parameter|slider|simulation|speed|rate|value)\b/i.test(text)
  ) {
    matched = simParams[0];
  }
  if (!matched) return null;

  const cur =
    currentValues && typeof currentValues[matched.id] === 'number'
      ? currentValues[matched.id]
      : matched.value;
  const span = matched.max - matched.min;
  const delta = Math.max(matched.step, Number((span * 0.2).toFixed(3)));
  let nextVal = cur;

  if (setMatch) {
    nextVal = Number(setMatch[2]);
  } else if (incMatch) {
    nextVal = cur + delta;
  } else if (decMatch) {
    nextVal = cur - delta;
  }

  if (!Number.isFinite(nextVal)) return null;
  nextVal = Math.min(matched.max, Math.max(matched.min, nextVal));
  if (matched.step > 0) {
    nextVal =
      Math.round((nextVal - matched.min) / matched.step) * matched.step +
      matched.min;
    nextVal = Number(Math.min(matched.max, Math.max(matched.min, nextVal)).toFixed(3));
  }

  const unitSuffix = matched.unit ? ` ${matched.unit}` : '';
  return {
    handledLocally: true,
    simulationUpdate: { paramId: matched.id, value: nextVal },
    sceneCommand: {
      type: 'set_simulation_param',
      simulationParamId: matched.id,
      simulationParamValue: nextVal,
    },
    spokenAck: `Set ${matched.label} to ${nextVal}${unitSuffix}.`,
  };
}

/**
 * Resolves natural conversational voice/text spatial commands directly against
 * the active 3D scene, assemblies, knowledge graph, charts, diagrams, and cards.
 */
export class SpatialVoiceCommandController {
  static resolve(params: {
    input: string;
    activePresentation: PresentationPayload | null;
    selectedObject: SpatialSelectionInfo | null;
    simulationValues?: Record<string, number>;
  }): SpatialVoiceResolution | null {
    const { input, activePresentation, selectedObject, simulationValues } = params;
    const text = input.trim();
    if (!text) return null;

    // 1. Show whole system / Restore hidden parts
    if (
      /\b(show\s+(me\s+)?(the\s+)?whole\s+system|show\s+(everything|all\s+parts|all\s+components)|restore\s+(all|hidden)\s+(parts|panels|objects)|unhide\s+all)\b/i.test(
        text
      )
    ) {
      return {
        handledLocally: true,
        sceneCommand: { type: 'show_whole_system' },
        spokenAck: 'Restoring the full 3D system and all connected elements.',
      };
    }

    // 2. Explode / Expand 3D assembly
    if (
      /\b(explode|expand|split\s+apart|separate\s+(the\s+)?parts|disassemble|open\s+up)\s*(?:the\s+|this\s+|that\s+)?(?:3d\s+)?(?:model|system|assembly|components|parts|motor|engine|structure|it)?\b/i.test(
        text
      ) &&
      !/\bexpand\s+on\b/i.test(text)
    ) {
      return {
        handledLocally: true,
        sceneCommand: {
          type: 'expand_object',
          targetId: selectedObject?.id || 'explainer_model',
        },
        spokenAck: 'Expanding the 3D assembly so each component is easier to inspect.',
      };
    }

    // 3. Collapse 3D assembly
    if (
      /\b(collapse|reassemble|put\s+(the\s+)?parts\s+back(\s+together)?|close\s+assembly)\b/i.test(
        text
      )
    ) {
      return {
        handledLocally: true,
        sceneCommand: { type: 'collapse_object' },
        spokenAck: 'Reassembling the 3D model.',
      };
    }

    // 4. Zoom in / Bring closer
    if (
      /\b(bring\s+(that|it|this)\s+closer|zoom\s+in|closer\s+look|move\s+closer)\b/i.test(
        text
      )
    ) {
      return {
        handledLocally: true,
        sceneCommand: {
          type: 'zoom_in',
          targetId: selectedObject?.id,
        },
        spokenAck: selectedObject
          ? `Bringing ${selectedObject.label} closer.`
          : 'Zooming in closer.',
      };
    }

    // 5. Zoom out / Step back
    if (/\b(zoom\s+out|step\s+back|pull\s+back|wider\s+view)\b/i.test(text)) {
      return {
        handledLocally: true,
        sceneCommand: { type: 'zoom_out' },
        spokenAck: 'Pulling back to a wider spatial view.',
      };
    }

    // 6. Return to main view / Reset 3D layout & camera
    if (
      /\b(return\s+to\s+(the\s+)?main\s+view|reset\s+(the\s+)?(view|camera|scene|layout)|recenter|center\s+view)\b/i.test(
        text
      )
    ) {
      return {
        handledLocally: true,
        sceneCommand: { type: 'reset_view' },
        spokenAck: 'Returning to the main spatial presenter view.',
      };
    }

    // 7. Rotate the 3D model / diagram / chart / graph
    if (
      /\b(rotate|spin|turn)\s+(?:(?:that|this|the)\s+)?(?:(?:3d|explainer|physics|bio|data)\s+)?(?:model|object|diagram|chart|graph|molecule|structure|stack|panel|it|around|left|right)\b/i.test(
        text
      )
    ) {
      const goLeft = /\bleft\b/i.test(text);
      const deltaYaw = goLeft ? -Math.PI * 0.45 : Math.PI * 0.45;
      return {
        handledLocally: true,
        sceneCommand: {
          type: 'rotate_model',
          targetId:
            selectedObject?.parentObjectId || selectedObject?.id || 'explainer_model',
          deltaYaw,
          deltaPitch: 0,
        },
        spokenAck: 'Rotating the 3D object for a better angle.',
      };
    }

    if (!activePresentation) return null;

    // 7b. Verbal simulation parameter adjustment ("Increase torque", "Set gravity to 12")
    const simCmd = resolveSimulationAdjustment(
      text,
      activePresentation,
      simulationValues
    );
    if (simCmd) {
      return simCmd;
    }

    // 8. Isolate component or panel ("Isolate the inverter", "Show only this part")
    const isolateMatch = text.match(
      /\b(?:isolate|show\s+only|focus\s+exclusively\s+on)\s+(.+?)(?:[.?!]|$)/i
    );
    if (isolateMatch) {
      const rawTarget = isolateMatch[1].trim();
      if (
        /^(this|that|it|this\s+part|that\s+part|this\s+component|selected)$/i.test(
          rawTarget
        ) &&
        selectedObject
      ) {
        return {
          handledLocally: true,
          sceneCommand: { type: 'isolate_object', targetId: selectedObject.id },
          spokenAck: `Isolating ${selectedObject.label}.`,
        };
      }
      const matches = findMatchingCandidates(rawTarget, activePresentation);
      if (matches.length > 1) {
        const names = matches.slice(0, 3).map((m) => m.label);
        return {
          handledLocally: true,
          needsClarification: true,
          clarificationAction: 'isolate',
          clarificationOptions: names,
          spokenAck: `Multiple elements match "${rawTarget}": ${names.join(
            ' or '
          )}. Which one should I isolate?`,
        };
      }
      if (matches.length === 1) {
        const m = matches[0];
        return {
          handledLocally: true,
          sceneCommand: { type: 'isolate_object', targetId: m.id },
          switchToView: m.preferredView,
          selectCardId: m.cardId,
          spokenAck: `Isolating ${m.label}.`,
        };
      }
    }

    // 9. Hide / Remove object or panel ("Hide that panel", "Remove the chart")
    const hideMatch = text.match(
      /\b(?:hide|remove|dismiss)\s+(?!the\s+presentation\b|the\s+explainer\b|everything\b)(.+?)(?:[.?!]|$)/i
    );
    if (hideMatch) {
      const rawTarget = hideMatch[1].trim();
      if (
        /^(this|that|it|this\s+panel|that\s+panel|this\s+part|this\s+card|selected)$/i.test(
          rawTarget
        ) &&
        selectedObject
      ) {
        return {
          handledLocally: true,
          sceneCommand: { type: 'hide_object', targetId: selectedObject.id },
          spokenAck: `Hiding ${selectedObject.label}. Say "show the whole system" to restore it.`,
        };
      }
      const matches = findMatchingCandidates(rawTarget, activePresentation);
      if (matches.length > 1) {
        const names = matches.slice(0, 3).map((m) => m.label);
        return {
          handledLocally: true,
          needsClarification: true,
          clarificationAction: 'hide',
          clarificationOptions: names,
          spokenAck: `Which one should I hide: ${names.join(' or ')}?`,
        };
      }
      if (matches.length === 1) {
        const m = matches[0];
        return {
          handledLocally: true,
          sceneCommand: { type: 'hide_object', targetId: m.id },
          spokenAck: `Hiding ${m.label}.`,
        };
      }
    }

    // 10. Relationship / Compare between named entities or selected pair
    const relPairMatch = text.match(
      /\b(?:show|highlight|focus|explain|describe|compare)\s+(?:the\s+)?(?:relationship|connection|link|interaction|difference)?\s*(?:between\s+)?(.+?)\s+(?:and|with|to|vs\.?|versus)\s+(.+?)(?:[.?!]|$)/i
    );
    if (relPairMatch) {
      const leftMatches = findMatchingCandidates(relPairMatch[1], activePresentation);
      const rightMatches = findMatchingCandidates(relPairMatch[2], activePresentation);
      if (leftMatches.length > 0 && rightMatches.length > 0) {
        const a = leftMatches[0];
        const b =
          rightMatches.find((r) => r.id !== a.id) || rightMatches[0];
        const wantsExplanation = /\b(explain|describe|compare|why|how)\b/i.test(text);
        const cmdType = /\bcompare\b/i.test(text)
          ? 'compare_objects'
          : 'focus_relationship';
        return {
          handledLocally: !wantsExplanation,
          sceneCommand: {
            type: cmdType,
            targetId: a.id,
            secondaryTargetId: b.id,
          },
          switchToView:
            cmdType === 'focus_relationship' &&
            activePresentation.availableViews.includes('knowledge_graph')
              ? 'knowledge_graph'
              : cmdType === 'compare_objects' &&
                activePresentation.availableViews.includes('comparison')
              ? 'comparison'
              : undefined,
          spokenAck: wantsExplanation
            ? undefined
            : `Highlighting the connection between ${a.label} and ${b.label}.`,
          rewrittenPrompt: wantsExplanation
            ? `Explain the relationship between "${a.label}" and "${b.label}" in the context of ${activePresentation.topic}.`
            : undefined,
        };
      }
    }

    // 11. Compare these two objects
    if (/\bcompare\s+(these|those|the)\s+two\b/i.test(text)) {
      const firstId = selectedObject?.id || activePresentation.cards[0]?.id;
      const secondId =
        activePresentation.chart?.data[1]?.id ||
        activePresentation.cards[1]?.id ||
        activePresentation.diagram?.[1]?.id;

      return {
        handledLocally: false,
        sceneCommand: {
          type: 'compare_objects',
          targetId: firstId,
          secondaryTargetId: secondId,
        },
        switchToView: activePresentation.availableViews.includes('comparison')
          ? 'comparison'
          : undefined,
        rewrittenPrompt: `Compare ${
          selectedObject?.label || activePresentation.cards[0]?.title || 'the primary element'
        } and ${
          activePresentation.cards[1]?.title ||
          activePresentation.chart?.data[1]?.label ||
          'the secondary element'
        } in the context of ${activePresentation.topic}.`,
      };
    }

    // 12. Ordinal object selection (e.g., "Show me the second chart", "Select the third bar/node")
    const ordMatch = text
      .toLowerCase()
      .match(/\b(first|1st|second|2nd|third|3rd|fourth|4th|fifth|5th)\b/);
    if (
      ordMatch &&
      /\b(show|select|focus|open|highlight|inspect|look at)\b/i.test(text)
    ) {
      const idx = ORDINAL_MAP[ordMatch[1]] ?? 0;
      if (
        /\b(bar|data point|metric|chart|column)\b/i.test(text) &&
        activePresentation.chart?.data[idx]
      ) {
        const pt = activePresentation.chart.data[idx];
        return {
          handledLocally: true,
          sceneCommand: { type: 'focus_object', targetId: pt.id },
          switchToView: activePresentation.availableViews.includes('statistics')
            ? 'statistics'
            : undefined,
          selectChartPointIndex: idx,
          spokenAck: `Focusing ${pt.label}: ${pt.formattedValue || `${pt.value}${pt.unit || ''}`}.`,
        };
      }
      if (
        /\b(node|stage|step|component)\b/i.test(text) &&
        activePresentation.diagram?.[idx]
      ) {
        const node = activePresentation.diagram[idx];
        return {
          handledLocally: true,
          sceneCommand: { type: 'focus_object', targetId: node.id },
          switchToView: activePresentation.availableViews.includes('diagram')
            ? 'diagram'
            : undefined,
          spokenAck: `Highlighting ${node.label} (${node.role}).`,
        };
      }
      if (activePresentation.cards[idx]) {
        const card = activePresentation.cards[idx];
        return {
          handledLocally: true,
          sceneCommand: { type: 'focus_object', targetId: card.id },
          selectCardId: card.id,
          spokenAck: `Focusing ${card.title}.`,
        };
      }
    }

    // 13. Focus on a named component, concept node, or card ("Focus on the inverter", "Inspect battery pack")
    const focusNamedMatch = text.match(
      /\b(?:focus\s+(?:in\s+)?on|zoom\s+(?:in\s+)?on|inspect|highlight|select)\s+(?!closer\b)(.+?)(?:[.?!]|$)/i
    );
    if (focusNamedMatch) {
      const rawTarget = focusNamedMatch[1].trim();
      const matches = findMatchingCandidates(rawTarget, activePresentation);
      if (matches.length > 1) {
        const names = matches.slice(0, 3).map((m) => m.label);
        return {
          handledLocally: true,
          needsClarification: true,
          clarificationAction: 'focus',
          clarificationOptions: names,
          spokenAck: `Which one would you like to focus on: ${names.join(' or ')}?`,
        };
      }
      if (matches.length === 1) {
        const m = matches[0];
        return {
          handledLocally: true,
          sceneCommand: { type: 'focus_object', targetId: m.id },
          switchToView: m.preferredView,
          selectCardId: m.cardId,
          selectChartPointIndex: m.chartPointIndex,
          spokenAck: `Focusing ${m.label}.`,
        };
      }
    }

    // 14. Go deeper into selected 3D component
    if (
      selectedObject &&
      /\bgo\s+deeper\s+(?:into|on)\s+(this|that|it)\b/i.test(text)
    ) {
      return {
        handledLocally: false,
        sceneCommand: { type: 'zoom_in', targetId: selectedObject.id },
        rewrittenPrompt: `Go deeper into "${selectedObject.label}"${
          selectedObject.subtitle ? ` (${selectedObject.subtitle})` : ''
        } in the context of ${activePresentation.topic}.`,
      };
    }

    // 15. Explain selected 3D component ("Explain this component", "What does this part do?")
    if (
      selectedObject &&
      /\b(explain|what does|describe|tell me about)\s+(this|that)\s*(component|part|node|bar|object|model|layer|element|concept)?\b/i.test(
        text
      ) &&
      text.split(/\s+/).length <= 10
    ) {
      return {
        handledLocally: false,
        sceneCommand: { type: 'focus_object', targetId: selectedObject.id },
        rewrittenPrompt: `Explain the selected 3D component "${selectedObject.label}"${
          selectedObject.subtitle ? ` (${selectedObject.subtitle})` : ''
        }${
          selectedObject.metricValue ? ` with value ${selectedObject.metricValue}` : ''
        } in relation to ${activePresentation.topic}. ${selectedObject.detail || ''}`,
      };
    }

    return null;
  }
}
