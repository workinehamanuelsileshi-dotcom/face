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
import { SceneDataValidator } from './SceneDataValidator';

const EV_RE =
  /\b(electric vehicle|electric car|ev\b|ev powertrain|regenerative braking|battery pack|inverter|induction motor|traction motor)\b/i;
const GRAVITY_RE =
  /\b(gravity|orbit|orbital|solar system|planet|planetarium|kepler|newton|pendulum|mechanics|force|acceleration)\b/i;
const PENDULUM_RE = /\b(pendulum|oscillation|harmonic oscillator|spring)\b/i;
const WAVE_RE = /\b(wave|interference|frequency|amplitude|acoustics|electromagnetic|resonance|optics|quantum wave)\b/i;
const MATH_RE = /\b(calculus|derivative|integral|matrix|eigen|manifold|topology|surface|paraboloid|sine|cosine|geometry|equation|algebra|probability)\b/i;
const TECH_RE = /\b(transformer|neural|llm|architecture|pipeline|database|cloud|kubernetes|network|microchip|cpu|gpu|compiler|distributed|software|protocol)\b/i;
const BIO_RE = /\b(dna|rna|protein|cell|mitochondria|crispr|neuron|synapse|biology|molecule|enzyme|photosynthesis|immune|genome)\b/i;
const BIZ_RE = /\b(market|revenue|strategy|pricing|economics|supply|demand|growth|competitor|valuation|portfolio|business)\b/i;

/**
 * Translates validated AI outputs and structured PresentationPayloads into
 * cohesive spatial scene blueprints, grounded knowledge graphs, and real
 * simulation parameter definitions without fabricating claims or URLs.
 */
export class SpatialIntelligenceEngine {
  static inferDomainAndTemplate(
    payload: PresentationPayload
  ): { domain: ExplainerSubjectDomain; templateId: SpatialTemplateId } {
    if (payload.spatialScene?.domain && payload.spatialScene?.templateId) {
      return {
        domain: payload.spatialScene.domain,
        templateId: payload.spatialScene.templateId,
      };
    }

    const corpus = `${payload.title} ${payload.topic} ${payload.summary} ${payload.cards
      .map((c) => `${c.title} ${c.summary}`)
      .join(' ')}`;

    if (EV_RE.test(corpus)) {
      return { domain: 'technology', templateId: 'electric_vehicle' };
    }
    if (PENDULUM_RE.test(corpus)) {
      return { domain: 'physics', templateId: 'pendulum_mechanics' };
    }
    if (WAVE_RE.test(corpus)) {
      return { domain: 'physics', templateId: 'wave_interference' };
    }
    if (GRAVITY_RE.test(corpus)) {
      return { domain: 'physics', templateId: 'solar_system_gravity' };
    }
    if (MATH_RE.test(corpus)) {
      return { domain: 'math', templateId: 'harmonic_surface' };
    }
    if (BIO_RE.test(corpus)) {
      return { domain: 'biology', templateId: 'molecular_helix' };
    }
    if (TECH_RE.test(corpus)) {
      return { domain: 'technology', templateId: 'neural_pipeline' };
    }
    if (BIZ_RE.test(corpus)) {
      return { domain: 'business', templateId: 'strategy_equilibrium' };
    }
    if (payload.timeline && payload.timeline.length > 0) {
      return { domain: 'research', templateId: 'timeline_chain' };
    }
    return { domain: 'research', templateId: 'concept_cluster' };
  }

  static inferCommunicationMethod(
    payload: PresentationPayload,
    templateId: SpatialTemplateId
  ): SpatialCommunicationMethod {
    if (payload.communicationMethod) return payload.communicationMethod;
    if (payload.spatialScene?.communicationMethod) {
      return payload.spatialScene.communicationMethod;
    }
    if (
      templateId === 'electric_vehicle' ||
      templateId === 'solar_system_gravity' ||
      templateId === 'pendulum_mechanics' ||
      templateId === 'wave_interference' ||
      templateId === 'harmonic_surface'
    ) {
      return 'simulation';
    }
    if (payload.diagram && payload.diagram.length > 0) {
      return 'step_demonstration';
    }
    if (payload.chart && payload.chart.data.length > 0) {
      return 'data_visualization';
    }
    if (payload.knowledgeGraph && payload.knowledgeGraph.entities.length > 0) {
      return 'knowledge_graph';
    }
    if (payload.layoutType === 'explainer') {
      return 'guided_presentation';
    }
    return 'info_cards';
  }

  static defaultSimulationParametersForTemplate(
    templateId: SpatialTemplateId
  ): SpatialSimulationParameter[] {
    switch (templateId) {
      case 'electric_vehicle':
        return [
          {
            id: 'throttle',
            label: 'Motor Power Demand',
            unit: '%',
            min: 0,
            max: 100,
            step: 5,
            value: 60,
            defaultValue: 60,
            affectsComponentIds: ['ev_battery', 'ev_inverter', 'ev_motor', 'ev_drivetrain'],
          },
          {
            id: 'regen',
            label: 'Regenerative Braking',
            unit: '%',
            min: 0,
            max: 100,
            step: 5,
            value: 20,
            defaultValue: 20,
            affectsComponentIds: ['ev_drivetrain', 'ev_motor', 'ev_inverter', 'ev_battery'],
          },
        ];
      case 'solar_system_gravity':
        return [
          {
            id: 'gravity',
            label: 'Gravitational Pull',
            unit: 'g',
            min: 0.4,
            max: 2.5,
            step: 0.1,
            value: 1.0,
            defaultValue: 1.0,
          },
          {
            id: 'timeScale',
            label: 'Orbital Velocity Scale',
            unit: 'x',
            min: 0.2,
            max: 2.5,
            step: 0.1,
            value: 1.0,
            defaultValue: 1.0,
          },
        ];
      case 'pendulum_mechanics':
        return [
          {
            id: 'gravity',
            label: 'Gravity Strength',
            unit: 'm/s2',
            min: 2,
            max: 20,
            step: 0.5,
            value: 9.8,
            defaultValue: 9.8,
          },
          {
            id: 'amplitude',
            label: 'Swing Angle',
            unit: 'deg',
            min: 10,
            max: 65,
            step: 5,
            value: 35,
            defaultValue: 35,
          },
        ];
      case 'wave_interference':
      case 'harmonic_surface':
        return [
          {
            id: 'frequency',
            label: 'Wave Frequency',
            unit: 'Hz',
            min: 0.5,
            max: 4.0,
            step: 0.25,
            value: 1.5,
            defaultValue: 1.5,
          },
          {
            id: 'amplitude',
            label: 'Wave Amplitude',
            unit: 'x',
            min: 0.3,
            max: 2.0,
            step: 0.1,
            value: 1.0,
            defaultValue: 1.0,
          },
        ];
      case 'neural_pipeline':
        return [
          {
            id: 'throughput',
            label: 'Signal Throughput',
            unit: 'x',
            min: 0.4,
            max: 2.4,
            step: 0.2,
            value: 1.0,
            defaultValue: 1.0,
          },
        ];
      default:
        return [];
    }
  }

  static buildDefaultComponentsForTemplate(
    templateId: SpatialTemplateId,
    payload: PresentationPayload
  ): SpatialComponentSpec[] {
    if (templateId === 'electric_vehicle') {
      return [
        {
          id: 'ev_battery',
          name: 'High-Voltage Battery Pack',
          role: 'Energy Storage',
          description:
            'Stores DC electrical energy in lithium-ion cell modules with active thermal cooling.',
          partKey: 'ev_battery',
          category: 'Storage',
          connectsTo: ['ev_inverter'],
        },
        {
          id: 'ev_inverter',
          name: 'Power Inverter & Controller',
          role: 'DC-to-AC Conversion',
          description:
            'Converts battery DC into variable-frequency three-phase AC power and regulates torque.',
          partKey: 'ev_inverter',
          category: 'Power Electronics',
          connectsTo: ['ev_motor'],
        },
        {
          id: 'ev_motor',
          name: 'Electric Traction Motor',
          role: 'Electromechanical Drive',
          description:
            'Generates rotating magnetic torque instantaneously and acts as a generator during regenerative braking.',
          partKey: 'ev_motor',
          category: 'Propulsion',
          connectsTo: ['ev_drivetrain'],
        },
        {
          id: 'ev_drivetrain',
          name: 'Reduction Gear & Wheels',
          role: 'Mechanical Output',
          description:
            'Transfers motor torque cleanly through a single-speed reduction gear directly to the wheels.',
          partKey: 'ev_drivetrain',
          category: 'Drivetrain',
          connectsTo: [],
        },
      ];
    }

    if (payload.diagram && payload.diagram.length > 0) {
      return payload.diagram.slice(0, 6).map((node, idx) => ({
        id: node.id,
        name: node.label,
        role: node.role || `Stage ${idx + 1}`,
        description:
          node.detail ||
          `${node.inputs ? `In: ${node.inputs}. ` : ''}${
            node.outputs ? `Out: ${node.outputs}.` : ''
          }`.trim() ||
          `Component in ${payload.topic}.`,
        partKey: `part_${idx}`,
        category: node.role,
        connectsTo: node.connectsTo,
      }));
    }

    return payload.cards.slice(0, 5).map((card, idx) => ({
      id: card.id,
      name: card.title,
      role: card.subtitle || card.kind,
      description: card.summary,
      partKey: `part_${idx}`,
      category: card.cardCategory,
      metrics: card.metrics?.slice(0, 2).map((m) => ({
        label: m.label,
        value: m.value,
      })),
      connectsTo: card.connectsToCardIds,
    }));
  }

  /**
   * Constructs a grounded SpatialKnowledgeGraphData strictly from actual
   * response cards, diagram nodes, components, comparison attributes, and sources.
   */
  static deriveKnowledgeGraphFromPayload(
    payload: PresentationPayload,
    components: SpatialComponentSpec[]
  ): SpatialKnowledgeGraphData | null {
    if (payload.knowledgeGraph && payload.knowledgeGraph.entities.length > 0) {
      const validated = SceneDataValidator.validateKnowledgeGraph(payload.knowledgeGraph);
      return validated
        ? SceneDataValidator.linkEntitiesToSpatialObjects(
            validated,
            components,
            (payload.cards || []).map((c) => c.id)
          )
        : null;
    }

    const entities: SpatialKnowledgeEntity[] = [];
    const relations: SpatialKnowledgeRelation[] = [];
    const seenIds = new Set<string>();

    // Prefer diagram or EV/domain components if rich, then cards
    for (let i = 0; i < components.length && entities.length < 8; i++) {
      const c = components[i];
      if (seenIds.has(c.id)) continue;
      seenIds.add(c.id);
      entities.push({
        id: c.id,
        name: c.name,
        description: c.description || c.role,
        category: c.category || c.role || 'Component',
        ...(c.metrics && c.metrics.length > 0 ? { attributes: c.metrics } : {}),
        associatedObjectId: c.id,
      });
    }

    for (let i = 0; i < payload.cards.length && entities.length < 10; i++) {
      const card = payload.cards[i];
      if (seenIds.has(card.id)) continue;
      seenIds.add(card.id);
      entities.push({
        id: card.id,
        name: card.title,
        description: card.summary,
        category: card.cardCategory || card.kind || 'Finding',
        ...(card.metrics && card.metrics.length > 0
          ? {
              attributes: card.metrics.slice(0, 3).map((m) => ({
                label: m.label,
                value: `${m.value}${m.delta ? ` (${m.delta})` : ''}`,
              })),
            }
          : {}),
        ...(card.mechanismNote ? { evidence: card.mechanismNote } : {}),
        associatedObjectId: card.id,
        ...(card.sourceIndices ? { sourceIndices: card.sourceIndices } : {}),
      });
    }

    if (entities.length === 0) return null;

    // Add edges strictly from declared connectsTo / connectsToCardIds / sequential chain
    const entityIdSet = new Set(entities.map((e) => e.id));
    components.forEach((c) => {
      c.connectsTo?.forEach((target, idx) => {
        if (entityIdSet.has(c.id) && entityIdSet.has(target) && c.id !== target) {
          relations.push({
            id: `rel_${c.id}_${target}_${idx}`,
            fromId: c.id,
            toId: target,
            label: c.role ? `drives / feeds` : 'connects to',
          });
        }
      });
    });

    payload.cards.forEach((card) => {
      card.connectsToCardIds?.forEach((target, idx) => {
        if (entityIdSet.has(card.id) && entityIdSet.has(target) && card.id !== target) {
          relations.push({
            id: `rel_${card.id}_${target}_${idx}`,
            fromId: card.id,
            toId: target,
            label: 'relates to',
          });
        }
      });
    });

    // If components came in sequential order with no explicit links yet, link sequential concept chain
    if (relations.length === 0 && entities.length >= 2) {
      for (let i = 0; i < entities.length - 1; i++) {
        relations.push({
          id: `rel_seq_${i}`,
          fromId: entities[i].id,
          toId: entities[i + 1].id,
          label: 'leads into',
        });
      }
    }

    return SceneDataValidator.validateKnowledgeGraph({
      title: `${payload.topic} Knowledge Graph`,
      summary: payload.summary,
      entities,
      relations,
    });
  }

  /**
   * Produces a fully validated, spatial-scene-ready PresentationPayload.
   */
  static synthesizeSpatialPresentation(
    rawPayload: PresentationPayload
  ): PresentationPayload {
    const validatedInput = SceneDataValidator.validatePresentationExtensions(rawPayload);
    const { domain, templateId } = this.inferDomainAndTemplate(validatedInput);
    const communicationMethod = this.inferCommunicationMethod(
      validatedInput,
      templateId
    );

    const existingScene = validatedInput.spatialScene;
    const components =
      existingScene && existingScene.components.length > 0
        ? existingScene.components
        : this.buildDefaultComponentsForTemplate(templateId, validatedInput);

    const simulationParameters =
      existingScene?.simulationParameters && existingScene.simulationParameters.length > 0
        ? existingScene.simulationParameters
        : this.defaultSimulationParametersForTemplate(templateId);

    const flows =
      existingScene?.flows && existingScene.flows.length > 0
        ? existingScene.flows
        : components
            .flatMap((c) =>
              (c.connectsTo || []).map((targetId, idx) => ({
                id: `flow_${c.id}_${targetId}_${idx}`,
                fromId: c.id,
                toId: targetId,
                label: `${c.role} → next`,
                intensity: 0.75,
              }))
            )
            .slice(0, 8);

    const spatialScene: SpatialSceneBlueprint = {
      communicationMethod,
      templateId,
      domain,
      title: existingScene?.title || validatedInput.title,
      subtitle: existingScene?.subtitle || validatedInput.topic,
      components,
      ...(flows.length > 0 ? { flows } : {}),
      ...(simulationParameters.length > 0 ? { simulationParameters } : {}),
    };

    const knowledgeGraph = this.deriveKnowledgeGraphFromPayload(
      validatedInput,
      components
    );

    const nextAvailableViews = Array.from(
      new Set([
        ...validatedInput.availableViews,
        ...(knowledgeGraph && knowledgeGraph.entities.length >= 2
          ? (['knowledge_graph'] as const)
          : []),
      ])
    );

    return SceneDataValidator.validatePresentationExtensions({
      ...validatedInput,
      communicationMethod,
      spatialScene,
      knowledgeGraph,
      availableViews: nextAvailableViews,
    });
  }
}
