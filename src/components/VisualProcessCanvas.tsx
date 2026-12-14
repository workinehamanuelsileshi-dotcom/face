import React, { useEffect } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  Pause,
  Play,
} from 'lucide-react';
import { DiagramNode, ExplanationProcessStage, PresentationCard } from '../types';
import { VisualTeachingEngine } from '../engines/VisualTeachingEngine';
import { useDiagramAnimationController } from '../controllers/DiagramAnimationController';

interface VisualProcessCanvasProps {
  title?: string;
  diagram?: DiagramNode[];
  cards?: PresentationCard[];
  syncedStepIndex?: number;
  reducedMotion?: boolean;
  onStageFocus?: (stage: ExplanationProcessStage) => void;
  onExplainStage: (prompt: string, stageTitle?: string) => void;
}

export const VisualProcessCanvas: React.FC<VisualProcessCanvasProps> = ({
  title = 'Interactive Mechanism & Flow',
  diagram,
  cards,
  syncedStepIndex,
  reducedMotion = false,
  onStageFocus,
  onExplainStage,
}) => {
  const stages = VisualTeachingEngine.resolveProcessStages({ diagram, cards });
  const diagCtrl = useDiagramAnimationController({
    totalSteps: stages.length,
    reducedMotion,
    autoPlay: true,
    stepDurationMs: 2800,
  });

  useEffect(() => {
    if (
      typeof syncedStepIndex === 'number' &&
      syncedStepIndex >= 0 &&
      syncedStepIndex < stages.length
    ) {
      diagCtrl.setActiveStepIndex(syncedStepIndex);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncedStepIndex, stages.length]);

  if (stages.length === 0) return null;

  const activeStage = stages[diagCtrl.activeStepIndex] || stages[0];

  return (
    <div className="rounded-2xl bg-white/95 dark:bg-[#0A1628]/95 border border-[#EAEAEA] dark:border-[#1E3354] p-4 sm:p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold text-[#06B6D4] dark:text-[#22D3EE]">
            Visual Breakdown
          </div>
          <h3 className="text-sm sm:text-base font-semibold text-[#111111] dark:text-slate-100 truncate">
            {title}
          </h3>
        </div>

        {stages.length > 1 && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                diagCtrl.stepPrev();
                const prevIdx =
                  (diagCtrl.activeStepIndex - 1 + stages.length) % stages.length;
                if (stages[prevIdx]) onStageFocus?.(stages[prevIdx]);
              }}
              aria-label="Previous process stage"
              className="h-7 w-7 rounded-lg bg-[#F7F9FC] dark:bg-[#0F213B] border border-[#EAEAEA] dark:border-[#1E3354] flex items-center justify-center text-[#4A4A4F] dark:text-slate-200 hover:bg-[#EAEAEA] dark:hover:bg-[#173055] transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={diagCtrl.togglePlay}
              aria-label={diagCtrl.isPlaying ? 'Pause stage animation' : 'Play stage animation'}
              className="h-7 px-2 rounded-lg bg-[#F7F9FC] dark:bg-[#0F213B] border border-[#EAEAEA] dark:border-[#1E3354] flex items-center gap-1 text-[11px] font-medium text-[#111111] dark:text-slate-200 hover:bg-[#EAEAEA] dark:hover:bg-[#173055] transition-colors"
            >
              {diagCtrl.isPlaying ? (
                <>
                  <Pause className="w-3 h-3" />
                  <span>Flow</span>
                </>
              ) : (
                <>
                  <Play className="w-3 h-3" />
                  <span>Play</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                diagCtrl.stepNext();
                const nextIdx = (diagCtrl.activeStepIndex + 1) % stages.length;
                if (stages[nextIdx]) onStageFocus?.(stages[nextIdx]);
              }}
              aria-label="Next process stage"
              className="h-7 w-7 rounded-lg bg-[#F7F9FC] dark:bg-[#0F213B] border border-[#EAEAEA] dark:border-[#1E3354] flex items-center justify-center text-[#4A4A4F] dark:text-slate-200 hover:bg-[#EAEAEA] dark:hover:bg-[#173055] transition-colors"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Animated Stage Sequence Nodes + Flow Connectors */}
      <div className="relative">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {stages.map((stage, idx) => {
            const isActive = idx === diagCtrl.activeStepIndex;
            const isConnected = activeStage.connectsTo.includes(stage.id);

            return (
              <button
                key={stage.id}
                type="button"
                onClick={() => {
                  diagCtrl.stepTo(idx);
                  onStageFocus?.(stage);
                }}
                className={`text-left p-3 rounded-xl border transition-all duration-200 ${
                  isActive
                    ? 'border-[#2563EB] dark:border-[#22D3EE] bg-[#EFF6FF] dark:bg-[#0F213B] shadow-[0_10px_24px_-14px_rgba(37,99,235,0.45)]'
                    : isConnected
                    ? 'border-[#06B6D4]/50 dark:border-[#06B6D4]/55 bg-[#F8FAFC] dark:bg-[#0D1D36]'
                    : 'border-[#EAEAEA] dark:border-[#1E3354] bg-[#FAFAFB] dark:bg-[#0A1628]/70 hover:border-[#2563EB]/40 dark:hover:border-[#06B6D4]/45'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span
                    className={`font-mono tabular-nums font-semibold ${
                      isActive
                        ? 'text-[#2563EB] dark:text-[#22D3EE]'
                        : 'text-[#76767C] dark:text-slate-400'
                    }`}
                  >
                    {String(stage.stepNumber).padStart(2, '0')} · {stage.role}
                  </span>

                  {isActive && (
                    <span className="text-[10px] font-semibold text-[#2563EB] dark:text-[#22D3EE]">
                      Active
                    </span>
                  )}
                </div>

                <div className="mt-1 text-xs sm:text-[13px] font-semibold text-[#111111] dark:text-slate-100">
                  {stage.title}
                </div>

                {/* Animated connector bar when flowing to next stage */}
                {idx + 1 < stages.length && (
                  <svg
                    viewBox="0 0 120 8"
                    className="mt-2 w-full h-2 overflow-visible"
                    aria-hidden="true"
                  >
                    <line
                      x1="0"
                      y1="4"
                      x2="120"
                      y2="4"
                      stroke={isActive ? '#06B6D4' : '#334155'}
                      strokeOpacity={isActive ? 0.9 : 0.25}
                      strokeWidth="1.5"
                      strokeDasharray={isActive ? '5 4' : undefined}
                      className={isActive && !reducedMotion ? 'animate-dash-flow' : undefined}
                    />
                  </svg>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Focused Stage Teaching Inspector */}
      <div className="rounded-xl bg-[#F7F9FC] dark:bg-[#0F213B]/80 border border-[#EAEAEA] dark:border-[#1E3354] p-3.5 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[11px] font-mono tabular-nums text-[#2563EB] dark:text-[#22D3EE]">
              Stage {activeStage.stepNumber} of {stages.length} · {activeStage.role}
            </div>
            <div className="mt-0.5 text-sm font-semibold text-[#111111] dark:text-slate-100">
              {activeStage.title}
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              onExplainStage(
                `Explain stage ${activeStage.stepNumber} ("${activeStage.title}") in detail, including how it connects to the rest of the process.`,
                activeStage.title
              )
            }
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0F213B] dark:bg-[#2563EB] text-[11px] font-medium text-white hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
          >
            <MessageSquare className="w-3 h-3" />
            <span>Explain stage</span>
          </button>
        </div>

        {activeStage.detail && (
          <p className="text-xs leading-relaxed text-[#4A4A4F] dark:text-slate-300">
            {activeStage.detail}
          </p>
        )}

        {(activeStage.inputs || activeStage.outputs) && (
          <div className="pt-1.5 border-t border-[#EAEAEA] dark:border-[#1E3354] grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
            {activeStage.inputs && (
              <div className="text-[#4A4A4F] dark:text-slate-300">
                <span className="font-semibold text-[#2563EB] dark:text-[#22D3EE]">
                  Input:{' '}
                </span>
                {activeStage.inputs}
              </div>
            )}
            {activeStage.outputs && (
              <div className="text-[#4A4A4F] dark:text-slate-300">
                <span className="font-semibold text-[#14B8A6] dark:text-[#2DD4BF]">
                  Output:{' '}
                </span>
                {activeStage.outputs}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
