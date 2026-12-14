import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Eye,
  EyeOff,
  Focus,
  GitFork,
  MessageSquare,
  RotateCcw,
} from 'lucide-react';
import {
  PresentationSource,
  SpatialKnowledgeEntity,
  SpatialKnowledgeGraphData,
  SpatialKnowledgeRelation,
} from '../types';
import { SpatialKnowledgeGraphEngine } from '../engines/SpatialKnowledgeGraphEngine';

interface SpatialKnowledgeGraphViewProps {
  graph: SpatialKnowledgeGraphData;
  sources: PresentationSource[];
  selectedEntityId: string | null;
  onSelectEntity: (entityId: string) => void;
  onFocusIn3D: (entity: SpatialKnowledgeEntity) => void;
  onInspect3DComponent?: (componentId: string) => void;
  onIsolateIn3D: (entityId: string | null) => void;
  onFocusRelationshipIn3D: (fromId: string, toId: string) => void;
  onAskPrompt: (prompt: string) => void;
}

export const SpatialKnowledgeGraphView: React.FC<SpatialKnowledgeGraphViewProps> = ({
  graph,
  sources,
  selectedEntityId,
  onSelectEntity,
  onFocusIn3D,
  onInspect3DComponent,
  onIsolateIn3D,
  onFocusRelationshipIn3D,
  onAskPrompt,
}) => {
  const [hideUnrelated, setHideUnrelated] = useState(false);
  const [activeRelationId, setActiveRelationId] = useState<string | null>(null);

  const activeEntity = useMemo(() => {
    return (
      graph.entities.find((e) => e.id === selectedEntityId) ||
      graph.entities[0] ||
      null
    );
  }, [graph.entities, selectedEntityId]);

  const filtered = useMemo(() => {
    return SpatialKnowledgeGraphEngine.filterGraph(
      graph,
      activeEntity?.id || null,
      hideUnrelated
    );
  }, [graph, activeEntity?.id, hideUnrelated]);

  const positioned = useMemo(
    () => SpatialKnowledgeGraphEngine.computeNodeLayout(filtered.entities, 360, 214),
    [filtered.entities]
  );

  const posById = useMemo(
    () => new Map(positioned.map((p) => [p.entity.id, p])),
    [positioned]
  );

  const entityRelations = useMemo(() => {
    if (!activeEntity) return [];
    return SpatialKnowledgeGraphEngine.getRelationsForEntity(graph, activeEntity.id);
  }, [graph, activeEntity]);

  const activeRelation: SpatialKnowledgeRelation | null = useMemo(() => {
    return (
      entityRelations.find((r) => r.id === activeRelationId) ||
      entityRelations[0] ||
      null
    );
  }, [entityRelations, activeRelationId]);

  const entitySources = useMemo(() => {
    if (!activeEntity?.sourceIndices?.length) return [];
    return activeEntity.sourceIndices.map((i) => sources[i]).filter(Boolean);
  }, [activeEntity, sources]);

  const toggleHideUnrelated = () => {
    const next = !hideUnrelated;
    setHideUnrelated(next);
    onIsolateIn3D(next && activeEntity ? activeEntity.id : null);
  };

  if (graph.entities.length === 0) {
    return null;
  }

  return (
    <div className="space-y-3">
      {/* Interactive Concept & Relation Map */}
      <div className="rounded-2xl bg-white dark:bg-[#0A1628] border border-[#EAEAEA] dark:border-[#1E3354] p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-[#111111] dark:text-slate-100 truncate">
              {graph.title || 'Knowledge Graph'}
            </h3>
            <p className="text-[11px] text-[#76767C] dark:text-slate-400">
              {filtered.entities.length} concepts · {filtered.relations.length} connections
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleHideUnrelated}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors whitespace-nowrap ${
                hideUnrelated
                  ? 'bg-[#0F213B] dark:bg-[#2563EB] border-[#2563EB] text-white'
                  : 'bg-[#F7F9FC] dark:bg-[#0F213B] border-[#EAEAEA] dark:border-[#1E3354] text-[#4A4A4F] dark:text-slate-200 hover:bg-[#EAEAEA] dark:hover:bg-[#173055]'
              }`}
            >
              {hideUnrelated ? (
                <>
                  <Eye className="w-3 h-3" />
                  <span>Show all</span>
                </>
              ) : (
                <>
                  <EyeOff className="w-3 h-3" />
                  <span>Hide unrelated</span>
                </>
              )}
            </button>
            {hideUnrelated && (
              <button
                type="button"
                onClick={() => {
                  setHideUnrelated(false);
                  onIsolateIn3D(null);
                }}
                aria-label="Reset graph filter"
                className="h-7 w-7 rounded-lg bg-[#F7F9FC] dark:bg-[#0F213B] border border-[#EAEAEA] dark:border-[#1E3354] flex items-center justify-center text-[#4A4A4F] dark:text-slate-300"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Interactive SVG Topology */}
        <div className="rounded-xl bg-[#F7F9FC] dark:bg-[#070E1C] border border-[#EAEAEA] dark:border-[#1E3354] overflow-hidden">
          <svg
            viewBox="0 0 360 214"
            className="w-full h-auto block select-none"
            role="img"
            aria-label={graph.title || 'Interactive knowledge graph'}
          >
            {/* Relations */}
            {filtered.relations.map((rel) => {
              const a = posById.get(rel.fromId);
              const b = posById.get(rel.toId);
              if (!a || !b) return null;
              const isSelectedEdge = activeRelation?.id === rel.id;
              const touchesActive =
                activeEntity?.id === rel.fromId || activeEntity?.id === rel.toId;
              const mx = (a.x + b.x) / 2;
              const my = (a.y + b.y) / 2;

              return (
                <g
                  key={rel.id}
                  onClick={() => {
                    setActiveRelationId(rel.id);
                    onFocusRelationshipIn3D(rel.fromId, rel.toId);
                  }}
                  className="cursor-pointer"
                >
                  <line
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke={
                      isSelectedEdge
                        ? '#7C3AED'
                        : touchesActive
                        ? '#06B6D4'
                        : '#94A3B8'
                    }
                    strokeOpacity={isSelectedEdge ? 0.95 : touchesActive ? 0.8 : 0.35}
                    strokeWidth={isSelectedEdge ? 2.6 : touchesActive ? 1.8 : 1.2}
                  />
                  {isSelectedEdge && (
                    <text
                      x={mx}
                      y={my - 5}
                      textAnchor="middle"
                      fontSize="8.5"
                      fontWeight="600"
                      className="fill-[#7C3AED] dark:fill-[#C4B5FD]"
                    >
                      {rel.label.slice(0, 22)}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Entity Nodes */}
            {positioned.map((node) => {
              const isActive = activeEntity?.id === node.entity.id;
              const shortTitle =
                node.entity.name.length > 18
                  ? `${node.entity.name.slice(0, 16)}…`
                  : node.entity.name;

              return (
                <g
                  key={node.entity.id}
                  onClick={() => onSelectEntity(node.entity.id)}
                  className="cursor-pointer"
                >
                  <rect
                    x={node.x - 50}
                    y={node.y - 16}
                    width={100}
                    height={32}
                    rx={8}
                    fill={
                      isActive
                        ? '#2563EB'
                        : node.isHub
                        ? '#0F213B'
                        : '#FFFFFF'
                    }
                    stroke={
                      isActive
                        ? '#22D3EE'
                        : node.isHub
                        ? '#2563EB'
                        : '#CBD5E1'
                    }
                    strokeWidth={isActive ? 2 : 1.2}
                  />
                  <text
                    x={node.x}
                    y={node.y + 3.5}
                    textAnchor="middle"
                    fontSize="9.5"
                    fontWeight={isActive || node.isHub ? '700' : '600'}
                    fill={
                      isActive || node.isHub ? '#F8FAFC' : '#111111'
                    }
                  >
                    {shortTitle}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Focused Entity Card */}
      {activeEntity && (
        <div className="rounded-2xl bg-white dark:bg-[#0A1628] border border-[#EAEAEA] dark:border-[#1E3354] p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#76767C] dark:text-slate-400">
            <span className="font-semibold text-[#2563EB] dark:text-[#22D3EE]">
              {activeEntity.category}
            </span>
            <span>
              {activeEntity.associatedObjectId ? 'Linked 3D component' : 'Concept Node'}
            </span>
          </div>

          <h4 className="text-sm font-semibold text-[#111111] dark:text-slate-100">
            {activeEntity.name}
          </h4>

          <p className="text-xs leading-relaxed text-[#4A4A4F] dark:text-slate-300">
            {activeEntity.description}
          </p>

          {activeEntity.attributes && activeEntity.attributes.length > 0 && (
            <div className="pt-2 border-t border-[#EAEAEA] dark:border-[#1E3354] grid grid-cols-2 gap-2.5">
              {activeEntity.attributes.slice(0, 4).map((attr, idx) => (
                <div key={idx} className="min-w-0">
                  <div className="text-[11px] text-[#76767C] dark:text-slate-400 truncate">
                    {attr.label}
                  </div>
                  <div className="text-xs font-mono tabular-nums font-semibold text-[#111111] dark:text-slate-100 truncate">
                    {attr.value}
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeEntity.evidence && (
            <div className="rounded-xl bg-[#F7F9FC] dark:bg-[#0F213B]/80 border border-[#2563EB]/20 dark:border-[#22D3EE]/25 px-3 py-2 text-xs text-[#4A4A4F] dark:text-slate-200">
              {activeEntity.evidence}
            </div>
          )}

          {entitySources.length > 0 && (
            <div className="flex flex-wrap gap-2.5 pt-0.5">
              {entitySources.map((src, idx) => (
                <a
                  key={idx}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2563EB] dark:text-[#22D3EE] hover:underline"
                >
                  <span className="truncate max-w-[180px]">{src.title}</span>
                  <ArrowUpRight className="w-3 h-3 shrink-0" />
                </a>
              ))}
            </div>
          )}

          <div className="pt-1 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onFocusIn3D(activeEntity)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F7F9FC] dark:bg-[#0F213B] border border-[#EAEAEA] dark:border-[#1E3354] text-[11px] font-medium text-[#111111] dark:text-slate-200 hover:bg-[#EAEAEA] dark:hover:bg-[#173055] transition-colors whitespace-nowrap"
            >
              <Focus className="w-3 h-3" />
              <span>Focus in 3D</span>
            </button>

            {activeEntity.associatedObjectId && onInspect3DComponent && (
              <button
                type="button"
                onClick={() => onInspect3DComponent(activeEntity.associatedObjectId!)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F7F9FC] dark:bg-[#0F213B] border border-[#2563EB]/30 dark:border-[#22D3EE]/35 text-[11px] font-medium text-[#2563EB] dark:text-[#22D3EE] hover:bg-[#EFF6FF] dark:hover:bg-[#173055] transition-colors whitespace-nowrap"
              >
                <span>Inspect 3D part</span>
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                onAskPrompt(
                  SpatialKnowledgeGraphEngine.buildEntityPrompt(
                    activeEntity,
                    entityRelations,
                    graph.entities
                  )
                )
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0F213B] dark:bg-[#2563EB] text-[11px] font-medium text-white hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              <MessageSquare className="w-3 h-3" />
              <span>Ask about concept</span>
            </button>
          </div>
        </div>
      )}

      {/* Relationship Explorer */}
      {entityRelations.length > 0 && (
        <div className="rounded-2xl bg-white dark:bg-[#0A1628] border border-[#EAEAEA] dark:border-[#1E3354] p-4 space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#111111] dark:text-slate-100">
            <GitFork className="w-3.5 h-3.5 text-[#7C3AED] dark:text-[#A78BFA]" />
            <span>Relationships</span>
          </div>

          <div className="space-y-1.5">
            {entityRelations.slice(0, 5).map((rel) => {
              const fromE = graph.entities.find((e) => e.id === rel.fromId);
              const toE = graph.entities.find((e) => e.id === rel.toId);
              const isSelectedRel = activeRelation?.id === rel.id;

              return (
                <div
                  key={rel.id}
                  onClick={() => {
                    setActiveRelationId(rel.id);
                    onFocusRelationshipIn3D(rel.fromId, rel.toId);
                  }}
                  className={`rounded-xl border px-3 py-2 cursor-pointer transition-colors ${
                    isSelectedRel
                      ? 'bg-[#F7F9FC] dark:bg-[#0F213B] border-[#7C3AED]/50 dark:border-[#A78BFA]/50'
                      : 'border-[#EAEAEA] dark:border-[#1E3354] hover:border-[#2563EB]/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 min-w-0 font-medium text-[#111111] dark:text-slate-100">
                      <span className="truncate max-w-[95px]">
                        {fromE?.name || rel.fromId}
                      </span>
                      <ArrowRight className="w-3 h-3 text-[#7C3AED] shrink-0" />
                      <span className="truncate max-w-[95px]">
                        {toE?.name || rel.toId}
                      </span>
                    </div>
                    <span className="text-[11px] font-medium text-[#7C3AED] dark:text-[#C4B5FD] shrink-0">
                      {rel.label}
                    </span>
                  </div>

                  {rel.mechanism && (
                    <p className="mt-1 text-[11px] text-[#4A4A4F] dark:text-slate-300">
                      {rel.mechanism}
                    </p>
                  )}

                  {isSelectedRel && (
                    <div className="mt-2 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onAskPrompt(
                            SpatialKnowledgeGraphEngine.buildRelationshipPrompt(
                              rel,
                              fromE,
                              toE
                            )
                          );
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0F213B] dark:bg-[#7C3AED] text-[11px] font-medium text-white hover:opacity-90 whitespace-nowrap"
                      >
                        <MessageSquare className="w-3 h-3" />
                        <span>Explain link</span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const nextId =
                            rel.fromId === activeEntity?.id ? rel.toId : rel.fromId;
                          onSelectEntity(nextId);
                        }}
                        className="px-2 py-1 rounded-lg bg-[#F7F9FC] dark:bg-[#0A1628] border border-[#EAEAEA] dark:border-[#1E3354] text-[11px] font-medium text-[#111111] dark:text-slate-200 whitespace-nowrap"
                      >
                        Jump to node
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
