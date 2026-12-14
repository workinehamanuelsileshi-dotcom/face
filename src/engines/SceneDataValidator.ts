import {
  ExplainerSubjectDomain,
  PresentationPayload,
  SpatialCommunicationMethod,
  SpatialComponentSpec,
  SpatialKnowledgeEntity,
  SpatialKnowledgeGraphData,
  SpatialKnowledgeRelation,
  SpatialSceneBlueprint,
  SpatialSimulationParameter,
  SpatialTemplateId,
} from '../types';

export const ALLOWED_COMMUNICATION_METHODS: ReadonlySet<SpatialCommunicationMethod> =
  new Set<SpatialCommunicationMethod>([
    'conversation',
    'info_cards',
    'interactive_diagram',
    'knowledge_graph',
    '3d_model',
    'data_visualization',
    'simulation',
    'guided_presentation',
    'step_demonstration',
  ]);

export const ALLOWED_TEMPLATE_IDS: ReadonlySet<SpatialTemplateId> =
  new Set<SpatialTemplateId>([
    'electric_vehicle',
    'solar_system_gravity',
    'pendulum_mechanics',
    'wave_interference',
    'harmonic_surface',
    'neural_pipeline',
    'molecular_helix',
    'strategy_equilibrium',
    'timeline_chain',
    'concept_cluster',
  ]);

export const ALLOWED_DOMAINS: ReadonlySet<ExplainerSubjectDomain> =
  new Set<ExplainerSubjectDomain>([
    'physics',
    'math',
    'business',
    'technology',
    'biology',
    'research',
    'general',
  ]);

function cleanString(val: unknown, fallback: string, maxLen: number): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return (trimmed || fallback).slice(0, maxLen);
}

function finiteNumber(val: unknown, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Pure deterministic validator and sanitizer for AI-generated spatial scene specs,
 * knowledge graphs, and simulation parameters. Enforces allowlisted 3D assembly
 * templates, bounded parameter ranges, and referential integrity across entities/edges.
 */
export class SceneDataValidator {
  static validateSimulationParameters(
    rawParams: unknown
  ): SpatialSimulationParameter[] {
    if (!Array.isArray(rawParams)) return [];
    const seenIds = new Set<string>();
    const out: SpatialSimulationParameter[] = [];

    for (let i = 0; i < rawParams.length && out.length < 4; i++) {
      const p = rawParams[i] as any;
      if (!p || typeof p !== 'object') continue;
      const rawId = cleanString(p.id, `param_${i + 1}`, 40).replace(
        /[^a-zA-Z0-9_-]/g,
        '_'
      );
      if (!rawId || seenIds.has(rawId)) continue;
      seenIds.add(rawId);

      const min = finiteNumber(p.min, 0);
      let max = finiteNumber(p.max, 100);
      if (max <= min) max = min + 10;
      const span = max - min;
      let step = Math.abs(finiteNumber(p.step, span / 20));
      if (step <= 0 || step > span) step = Number((span / 20).toFixed(3)) || 1;

      const defaultRaw = finiteNumber(p.defaultValue ?? p.value, (min + max) / 2);
      const defaultValue = Math.min(max, Math.max(min, defaultRaw));
      const value = Math.min(max, Math.max(min, finiteNumber(p.value, defaultValue)));

      out.push({
        id: rawId,
        label: cleanString(p.label, `Parameter ${i + 1}`, 42),
        ...(typeof p.unit === 'string' && p.unit.trim()
          ? { unit: p.unit.trim().slice(0, 14) }
          : {}),
        min,
        max,
        step,
        value,
        defaultValue,
        ...(Array.isArray(p.affectsComponentIds)
          ? {
              affectsComponentIds: p.affectsComponentIds
                .slice(0, 6)
                .map((x: unknown) => cleanString(x, '', 48))
                .filter(Boolean),
            }
          : {}),
      });
    }

    return out;
  }

  static validateSpatialScene(rawScene: unknown): SpatialSceneBlueprint | null {
    if (!rawScene || typeof rawScene !== 'object') return null;
    const s = rawScene as any;

    const communicationMethod: SpatialCommunicationMethod =
      ALLOWED_COMMUNICATION_METHODS.has(s.communicationMethod)
        ? s.communicationMethod
        : 'guided_presentation';

    const templateId: SpatialTemplateId = ALLOWED_TEMPLATE_IDS.has(s.templateId)
      ? s.templateId
      : 'concept_cluster';

    const domain: ExplainerSubjectDomain = ALLOWED_DOMAINS.has(s.domain)
      ? s.domain
      : 'general';

    const rawComponents = Array.isArray(s.components) ? s.components : [];
    const seenCompIds = new Set<string>();
    const components: SpatialComponentSpec[] = [];

    for (let i = 0; i < rawComponents.length && components.length < 8; i++) {
      const c = rawComponents[i];
      if (!c || typeof c !== 'object') continue;
      const id = cleanString(c.id, `comp_${i + 1}`, 48).replace(
        /[^a-zA-Z0-9_-]/g,
        '_'
      );
      if (seenCompIds.has(id)) continue;
      seenCompIds.add(id);

      components.push({
        id,
        name: cleanString(c.name, `Component ${i + 1}`, 60),
        role: cleanString(c.role, 'Element', 48),
        description: cleanString(c.description, '', 260),
        partKey: cleanString(c.partKey || id, id, 48),
        ...(typeof c.category === 'string' && c.category.trim()
          ? { category: c.category.trim().slice(0, 32) }
          : {}),
        ...(Array.isArray(c.metrics)
          ? {
              metrics: c.metrics
                .slice(0, 3)
                .filter((m: any) => m && (m.label || m.value))
                .map((m: any) => ({
                  label: cleanString(m.label, 'Metric', 32),
                  value: cleanString(String(m.value ?? '—'), '—', 32),
                })),
            }
          : {}),
        ...(Array.isArray(c.connectsTo)
          ? {
              connectsTo: c.connectsTo
                .slice(0, 5)
                .map((x: unknown) => cleanString(x, '', 48))
                .filter(Boolean),
            }
          : {}),
      });
    }

    const validCompIds = new Set(components.map((c) => c.id));
    const rawFlows = Array.isArray(s.flows) ? s.flows : [];
    const flows: NonNullable<SpatialSceneBlueprint['flows']> = [];
    for (let i = 0; i < rawFlows.length && flows.length < 10; i++) {
      const f = rawFlows[i];
      if (!f || typeof f !== 'object') continue;
      const fromId = cleanString(f.fromId, '', 48);
      const toId = cleanString(f.toId, '', 48);
      if (!fromId || !toId || fromId === toId) continue;
      if (validCompIds.size > 0 && (!validCompIds.has(fromId) || !validCompIds.has(toId))) {
        continue;
      }
      flows.push({
        id: cleanString(f.id, `flow_${i + 1}`, 48),
        fromId,
        toId,
        label: cleanString(f.label, 'Flow', 48),
        ...(typeof f.intensity === 'number' && Number.isFinite(f.intensity)
          ? { intensity: Math.min(1, Math.max(0.1, f.intensity)) }
          : {}),
      });
    }

    const simulationParameters = this.validateSimulationParameters(
      s.simulationParameters
    );

    return {
      communicationMethod,
      templateId,
      domain,
      title: cleanString(s.title, 'Spatial Scene', 90),
      ...(typeof s.subtitle === 'string' && s.subtitle.trim()
        ? { subtitle: s.subtitle.trim().slice(0, 100) }
        : {}),
      components,
      ...(flows.length > 0 ? { flows } : {}),
      ...(simulationParameters.length > 0 ? { simulationParameters } : {}),
    };
  }

  static validateKnowledgeGraph(
    rawGraph: unknown
  ): SpatialKnowledgeGraphData | null {
    if (!rawGraph || typeof rawGraph !== 'object') return null;
    const g = rawGraph as any;
    const rawEntities = Array.isArray(g.entities) ? g.entities : [];
    if (rawEntities.length === 0) return null;

    const seenEntityIds = new Set<string>();
    const entities: SpatialKnowledgeEntity[] = [];

    for (let i = 0; i < rawEntities.length && entities.length < 12; i++) {
      const e = rawEntities[i];
      if (!e || typeof e !== 'object') continue;
      const id = cleanString(e.id, `entity_${i + 1}`, 48).replace(
        /[^a-zA-Z0-9_-]/g,
        '_'
      );
      if (seenEntityIds.has(id)) continue;
      seenEntityIds.add(id);

      entities.push({
        id,
        name: cleanString(e.name, `Concept ${i + 1}`, 64),
        description: cleanString(e.description, '', 320),
        category: cleanString(e.category, 'Concept', 36),
        ...(Array.isArray(e.attributes)
          ? {
              attributes: e.attributes
                .slice(0, 4)
                .filter((a: any) => a && (a.label || a.value))
                .map((a: any) => ({
                  label: cleanString(a.label, 'Attribute', 32),
                  value: cleanString(String(a.value ?? '—'), '—', 64),
                })),
            }
          : {}),
        ...(typeof e.evidence === 'string' && e.evidence.trim()
          ? { evidence: e.evidence.trim().slice(0, 260) }
          : {}),
        ...(Array.isArray(e.relatedIds)
          ? {
              relatedIds: e.relatedIds
                .slice(0, 6)
                .map((r: unknown) => cleanString(r, '', 48))
                .filter(Boolean),
            }
          : {}),
        ...(typeof e.associatedObjectId === 'string' && e.associatedObjectId.trim()
          ? { associatedObjectId: e.associatedObjectId.trim().slice(0, 48) }
          : {}),
        ...(Array.isArray(e.sourceIndices)
          ? {
              sourceIndices: e.sourceIndices
                .filter((idx: unknown) => typeof idx === 'number' && idx >= 0)
                .slice(0, 4),
            }
          : {}),
      });
    }

    if (entities.length === 0) return null;

    const entityIds = new Set(entities.map((e) => e.id));
    const rawRelations = Array.isArray(g.relations) ? g.relations : [];
    const relations: SpatialKnowledgeRelation[] = [];
    const seenEdges = new Set<string>();

    for (let i = 0; i < rawRelations.length && relations.length < 18; i++) {
      const r = rawRelations[i];
      if (!r || typeof r !== 'object') continue;
      const fromId = cleanString(r.fromId, '', 48);
      const toId = cleanString(r.toId, '', 48);
      if (!fromId || !toId || fromId === toId) continue;
      if (!entityIds.has(fromId) || !entityIds.has(toId)) continue;
      const edgeKey = `${fromId}->${toId}:${cleanString(r.label, '', 40)}`;
      if (seenEdges.has(edgeKey)) continue;
      seenEdges.add(edgeKey);

      relations.push({
        id: cleanString(r.id, `rel_${i + 1}`, 48),
        fromId,
        toId,
        label: cleanString(r.label, 'connects to', 48),
        ...(typeof r.strength === 'number' && Number.isFinite(r.strength)
          ? { strength: Math.min(1, Math.max(0.1, r.strength)) }
          : {}),
        ...(typeof r.mechanism === 'string' && r.mechanism.trim()
          ? { mechanism: r.mechanism.trim().slice(0, 220) }
          : {}),
      });
    }

    // Also link relatedIds that exist in entities
    const normalizedEntities = entities.map((e) => ({
      ...e,
      relatedIds: Array.from(
        new Set([
          ...(e.relatedIds || []).filter((rid) => entityIds.has(rid) && rid !== e.id),
          ...relations.filter((r) => r.fromId === e.id).map((r) => r.toId),
          ...relations.filter((r) => r.toId === e.id).map((r) => r.fromId),
        ])
      ),
    }));

    return {
      ...(typeof g.title === 'string' && g.title.trim()
        ? { title: g.title.trim().slice(0, 80) }
        : {}),
      ...(typeof g.summary === 'string' && g.summary.trim()
        ? { summary: g.summary.trim().slice(0, 220) }
        : {}),
      entities: normalizedEntities,
      relations,
    };
  }

  static linkEntitiesToSpatialObjects(
    graph: SpatialKnowledgeGraphData,
    components: SpatialComponentSpec[],
    cardIds: string[] = []
  ): SpatialKnowledgeGraphData {
    if (!graph.entities.length) return graph;
    const compIds = new Set(components.map((c) => c.id));
    const cardIdSet = new Set(cardIds);
    const normalize = (s: string) =>
      s
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .trim();

    const linkedEntities = graph.entities.map((entity) => {
      if (
        entity.associatedObjectId &&
        (compIds.has(entity.associatedObjectId) || cardIdSet.has(entity.associatedObjectId))
      ) {
        return entity;
      }

      // 1. Exact ID or partKey match
      const byExact = components.find(
        (c) =>
          c.id === entity.id ||
          c.partKey === entity.id ||
          c.id === entity.associatedObjectId ||
          c.partKey === entity.associatedObjectId
      );
      if (byExact) {
        return { ...entity, associatedObjectId: byExact.id };
      }

      // 2. Normalized name / token overlap match against components
      const eNorm = normalize(entity.name);
      const eTokens = eNorm.split(/\s+/).filter((t) => t.length >= 3);
      let bestComp: SpatialComponentSpec | null = null;
      let bestScore = 0;

      for (const comp of components) {
        const cNorm = normalize(`${comp.name} ${comp.role}`);
        if (!cNorm || !eNorm) continue;
        if (cNorm.includes(eNorm) || eNorm.includes(normalize(comp.name))) {
          bestComp = comp;
          bestScore = 10;
          break;
        }
        let overlap = 0;
        for (const tok of eTokens) {
          if (cNorm.includes(tok)) overlap += 1;
        }
        if (overlap > bestScore) {
          bestScore = overlap;
          bestComp = comp;
        }
      }

      if (bestComp && bestScore >= 1) {
        return { ...entity, associatedObjectId: bestComp.id };
      }

      if (cardIdSet.has(entity.id)) {
        return { ...entity, associatedObjectId: entity.id };
      }

      return entity;
    });

    return {
      ...graph,
      entities: linkedEntities,
    };
  }

  static validatePresentationExtensions(
    payload: PresentationPayload
  ): PresentationPayload {
    const spatialScene = this.validateSpatialScene(payload.spatialScene);
    const rawGraph = this.validateKnowledgeGraph(payload.knowledgeGraph);
    const knowledgeGraph =
      rawGraph && spatialScene
        ? this.linkEntitiesToSpatialObjects(
            rawGraph,
            spatialScene.components,
            (payload.cards || []).map((c) => c.id)
          )
        : rawGraph;

    return {
      ...payload,
      ...(spatialScene
        ? {
            spatialScene,
            communicationMethod: spatialScene.communicationMethod,
          }
        : {}),
      ...(knowledgeGraph ? { knowledgeGraph } : {}),
    };
  }
}
