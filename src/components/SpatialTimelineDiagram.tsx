import React, { useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { DiagramNode, TimelineItem } from '../types';
import { VisualProcessCanvas } from './VisualProcessCanvas';

interface SpatialTimelineDiagramProps {
  mode: 'timeline' | 'diagram';
  timeline?: TimelineItem[];
  diagram?: DiagramNode[];
  syncedStepIndex?: number;
  reducedMotion?: boolean;
  onExplainItem: (prompt: string) => void;
}

export const SpatialTimelineDiagram: React.FC<SpatialTimelineDiagramProps> = ({
  mode,
  timeline,
  diagram,
  syncedStepIndex,
  reducedMotion = false,
  onExplainItem,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  if (mode === 'timeline' && timeline && timeline.length > 0) {
    return (
      <div className="rounded-2xl bg-white/95 dark:bg-[#0A1628]/94 border border-[#EAEAEA] dark:border-[#1E3354] p-4 sm:p-5">
        <h3 className="text-sm sm:text-base font-semibold text-[#111111] dark:text-slate-100">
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
                    ? 'border-[#2563EB] dark:border-[#22D3EE] bg-[#EFF6FF]/60 dark:bg-[#0F213B]'
                    : 'border-[#EAEAEA] dark:border-[#1E3354] hover:border-[#2563EB]/45 dark:hover:border-[#06B6D4]/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono tabular-nums font-semibold text-[#2563EB] dark:text-[#22D3EE]">
                    {item.dateOrStep}
                  </span>
                  {item.status && (
                    <span
                      className={`text-[11px] capitalize ${
                        item.status === 'verified'
                          ? 'text-[#14B8A6] dark:text-[#2DD4BF]'
                          : 'text-[#F59E0B]'
                      }`}
                    >
                      {item.status}
                    </span>
                  )}
                </div>
                <div className="mt-1 text-xs sm:text-sm font-semibold text-[#111111] dark:text-slate-100">
                  {item.title}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#4A4A4F] dark:text-slate-300">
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
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0F213B] dark:bg-[#2563EB] text-[11px] font-medium text-white"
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
      <VisualProcessCanvas
        diagram={diagram}
        syncedStepIndex={syncedStepIndex}
        reducedMotion={reducedMotion}
        onExplainStage={(prompt) => onExplainItem(prompt)}
      />
    );
  }

  return null;
};
