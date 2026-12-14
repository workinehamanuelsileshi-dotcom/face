import {
  SpatialKnowledgeEntity,
  SpatialKnowledgeGraphData,
  SpatialKnowledgeRelation,
} from '../types';

export interface PositionedGraphNode {
  entity: SpatialKnowledgeEntity;
  x: number;
  y: number;
  isHub: boolean;
}

/**
 * Pure analytical engine for querying, filtering, positioning, and exploring
 * the live Spatial Knowledge Graph without mutating source data.
 */
export class SpatialKnowledgeGraphEngine {
  static getRelationsForEntity(
    graph: SpatialKnowledgeGraphData,
    entityId: string
  ): SpatialKnowledgeRelation[] {
    return graph.relations.filter(
      (r) => r.fromId === entityId || r.toId === entityId
    );
  }

  static getNeighborIds(
    graph: SpatialKnowledgeGraphData,
    entityId: string
  ): Set<string> {
    const out = new Set<string>([entityId]);
    for (const r of graph.relations) {
      if (r.fromId === entityId) out.add(r.toId);
      if (r.toId === entityId) out.add(r.fromId);
    }
    const entity = graph.entities.find((e) => e.id === entityId);
    entity?.relatedIds?.forEach((id) => out.add(id));
    return out;
  }

  static filterGraph(
    graph: SpatialKnowledgeGraphData,
    focusEntityId: string | null,
    hideUnrelated: boolean
  ): {
    entities: SpatialKnowledgeEntity[];
    relations: SpatialKnowledgeRelation[];
  } {
    if (!hideUnrelated || !focusEntityId) {
      return {
        entities: graph.entities,
        relations: graph.relations,
      };
    }
    const allowed = this.getNeighborIds(graph, focusEntityId);
    return {
      entities: graph.entities.filter((e) => allowed.has(e.id)),
      relations: graph.relations.filter(
        (r) => allowed.has(r.fromId) && allowed.has(r.toId)
      ),
    };
  }

  static computeNodeLayout(
    entities: SpatialKnowledgeEntity[],
    width = 360,
    height = 216
  ): PositionedGraphNode[] {
    if (entities.length === 0) return [];
    const cx = width / 2;
    const cy = height / 2;
    if (entities.length === 1) {
      return [{ entity: entities[0], x: cx, y: cy, isHub: true }];
    }

    const result: PositionedGraphNode[] = [
      { entity: entities[0], x: cx, y: cy, isHub: true },
    ];
    const outer = entities.slice(1);
    const rx = width * 0.34;
    const ry = height * 0.35;

    outer.forEach((entity, idx) => {
      const angle = (idx / outer.length) * Math.PI * 2 - Math.PI / 2;
      result.push({
        entity,
        x: cx + Math.cos(angle) * rx,
        y: cy + Math.sin(angle) * ry,
        isHub: false,
      });
    });
    return result;
  }

  static findMatchingEntities(
    graph: SpatialKnowledgeGraphData,
    query: string
  ): SpatialKnowledgeEntity[] {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return graph.entities.filter((e) => {
      const name = e.name.toLowerCase();
      const cat = e.category.toLowerCase();
      return name.includes(q) || q.includes(name) || cat === q;
    });
  }

  static buildEntityPrompt(
    entity: SpatialKnowledgeEntity,
    relations: SpatialKnowledgeRelation[],
    allEntities: SpatialKnowledgeEntity[]
  ): string {
    const namesById = new Map(allEntities.map((e) => [e.id, e.name]));
    const links = relations
      .slice(0, 3)
      .map((r) => {
        const otherId = r.fromId === entity.id ? r.toId : r.fromId;
        return `${r.label} ${namesById.get(otherId) || otherId}`;
      })
      .join('; ');
    return links
      ? `Explain "${entity.name}" (${entity.category}) and how it ${links}.`
      : `Explain "${entity.name}" (${entity.category}) in detail.`;
  }

  static buildRelationshipPrompt(
    relation: SpatialKnowledgeRelation,
    fromEntity: SpatialKnowledgeEntity | undefined,
    toEntity: SpatialKnowledgeEntity | undefined
  ): string {
    const fromName = fromEntity?.name || relation.fromId;
    const toName = toEntity?.name || relation.toId;
    return `Explain the relationship between "${fromName}" and "${toName}" (${relation.label}).`;
  }
}
