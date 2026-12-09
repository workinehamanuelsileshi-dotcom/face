import React, { useState } from 'react';
import { ArrowRight, MessageSquare } from 'lucide-react';
import { DiagramNode, TimelineItem } from '../types';

interface SpatialTimelineDiagramProps {
  mode: 'timeline' | 'diagram';
  timeline?: TimelineItem[];
  diagram?: DiagramNode[];
  onExplainItem: (prompt: string) => void;
}

export const SpatialTimelineDiagram: React.FC<SpatialTimelineDiagramProps> = ({
  mode,
  timeline,
  diagram,
  onExplainItem,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  if (mode === 'timeline' && timeline && timeline.length > 0) {
    return (
      <div className="rounded-2xl bg-white/95 dark:bg-[#161618]/95 border border-[#EAEAEA] dark:border-zinc-800 p-4 sm:p-5">
        <h3 className="text-sm sm:text-base font-semibold text-[#111111] dark:text-zinc-100">
          Timeline & Milestones
        </h3>

        <div className="mt-4 space-y-3">
          {timeline.map((item) => {
            const isSelected = selectedId === item.id;
            return (
              <div
                key={item.id}
                onClick={() => setSelectedId(item.id)}
                className={`p-3 rounded-xl border transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-[#647F9B] dark:border-[#7894B2] bg-[#F7F7F7]/80 dark:bg-zinc-900/70'
                    : 'border-[#EAEAEA] dark:border-zinc-800 hover:border-[#A6A6A6] dark:hover:border-zinc-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono tabular-nums font-semibold text-[#647F9B] dark:text-[#7894B2]">
                    {item.dateOrStep}
                  </span>
                  {item.status && (
                    <span className="text-[11px] text-[#76767C] dark:text-zinc-400 capitalize">
                      {item.status}
                    </span>
                  )}
                </div>
                <div className="mt-1 text-xs sm:text-sm font-semibold text-[#111111] dark:text-zinc-100">
                  {item.title}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#4A4A4F] dark:text-zinc-300">
                  {item.detail}
                </p>
                {isSelected && (
                  <div className="mt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onExplainItem(
                          `Explain the milestone "${item.title}" (${item.dateOrStep}) in more detail.`
                        );
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-800 border border-[#EAEAEA] dark:border-zinc-700 text-[11px] font-medium text-[#111111] dark:text-zinc-100"
                    >
                      <MessageSquare className="w-3 h-3" />
                      <span>Explain milestone</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (mode === 'diagram' && diagram && diagram.length > 0) {
    return (
      <div className="rounded-2xl bg-white/95 dark:bg-[#161618]/95 border border-[#EAEAEA] dark:border-zinc-800 p-4 sm:p-5">
        <h3 className="text-sm sm:text-base font-semibold text-[#111111] dark:text-zinc-100">
          System & Process Architecture
        </h3>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {diagram.map((node, idx) => {
            const isSelected = selectedId === node.id;
            return (
              <div
                key={node.id}
                onClick={() => setSelectedId(node.id)}
                className={`p-3 rounded-xl border transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-[#647F9B] dark:border-[#7894B2] bg-[#F7F7F7]/80 dark:bg-zinc-900/70'
                    : 'border-[#EAEAEA] dark:border-zinc-800 hover:border-[#A6A6A6] dark:hover:border-zinc-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#76767C] dark:text-zinc-400">
                  <span className="font-mono tabular-nums">
                    {String(idx + 1).padStart(2, '0')} · {node.role}
                  </span>
                  {node.connectsTo && node.connectsTo.length > 0 && (
                    <ArrowRight className="w-3 h-3 shrink-0" />
                  )}
                </div>
                <div className="mt-1 text-xs sm:text-sm font-semibold text-[#111111] dark:text-zinc-100">
                  {node.label}
                </div>
                {node.detail && (
                  <p className="mt-1 text-xs leading-relaxed text-[#4A4A4F] dark:text-zinc-300">
                    {node.detail}
                  </p>
                )}
                {isSelected && (
                  <div className="mt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onExplainItem(
                          `Explain how "${node.label}" (${node.role}) works in this diagram.`
                        );
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-800 border border-[#EAEAEA] dark:border-zinc-700 text-[11px] font-medium text-[#111111] dark:text-zinc-100"
                    >
                      <MessageSquare className="w-3 h-3" />
                      <span>Explain stage</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return null;
};
