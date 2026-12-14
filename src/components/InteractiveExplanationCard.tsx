import React, { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Cpu,
  GitBranch,
  Lightbulb,
  MessageSquare,
  Scale,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  ExplainerActionType,
  ExplanationCardKind,
  PresentationCard,
  PresentationSource,
} from '../types';
import { ExplanationStructureEngine } from '../engines/ExplanationStructureEngine';
import { VisualTeachingEngine } from '../engines/VisualTeachingEngine';

interface InteractiveExplanationCardProps {
  card: PresentationCard;
  index: number;
  sources: PresentationSource[];
  isSelected: boolean;
  isExpanded: boolean;
  isSpeechSynced?: boolean;
  reducedMotion?: boolean;
  onSelect: () => void;
  onToggleExpand: () => void;
  onExplainerAction: (action: ExplainerActionType, card: PresentationCard) => void;
}

const KIND_ACCENT: Record<
  ExplanationCardKind,
  { label: string; colorClass: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  concept: {
    label: 'Concept',
    colorClass: 'text-[#2563EB] dark:text-[#22D3EE]',
    Icon: BookOpen,
  },
  process: {
    label: 'Process',
    colorClass: 'text-[#06B6D4] dark:text-[#22D3EE]',
    Icon: Cpu,
  },
  data: {
    label: 'Data',
    colorClass: 'text-[#2563EB] dark:text-[#38BDF8]',
    Icon: TrendingUp,
  },
  comparison: {
    label: 'Comparison',
    colorClass: 'text-[#7C3AED] dark:text-[#A78BFA]',
    Icon: Scale,
  },
  timeline: {
    label: 'Timeline',
    colorClass: 'text-[#14B8A6] dark:text-[#2DD4BF]',
    Icon: GitBranch,
  },
  evidence: {
    label: 'Evidence',
    colorClass: 'text-[#14B8A6] dark:text-[#2DD4BF]',
    Icon: ShieldCheck,
  },
  example: {
    label: 'Example',
    colorClass: 'text-[#F59E0B] dark:text-[#FBBF24]',
    Icon: Sparkles,
  },
  insight: {
    label: 'Insight',
    colorClass: 'text-[#7C3AED] dark:text-[#A78BFA]',
    Icon: Lightbulb,
  },
};

export const InteractiveExplanationCard: React.FC<InteractiveExplanationCardProps> = ({
  card,
  index,
  sources,
  isSelected,
  isExpanded,
  isSpeechSynced = false,
  reducedMotion = false,
  onSelect,
  onToggleExpand,
  onExplainerAction,
}) => {
  const [activeStageIdx, setActiveStageIdx] = useState(0);
  const kind = ExplanationStructureEngine.resolveCardExplanationKind(card);
  const meta = KIND_ACCENT[kind] || KIND_ACCENT.concept;
  const KindIcon = meta.Icon;

  const verificationLabel =
    card.verification === 'verified'
      ? 'Verified'
      : card.verification === 'unavailable'
      ? 'Unverified'
      : 'Estimate';

  const linkedSources = (card.sourceIndices || [])
    .map((idx) => sources[idx])
    .filter(Boolean);

  const sectionLabel = card.sectionType
    ? ExplanationStructureEngine.getSectionLabel(card.sectionType)
    : meta.label;

  const stages = card.processStages || [];
  const activeStage = stages[activeStageIdx] || null;
  const revealDelay = VisualTeachingEngine.getEntranceDelayMs(index, reducedMotion);

  return (
    <article
      onClick={onSelect}
      style={{ animationDelay: `${revealDelay}ms` }}
      className={`animate-card-reveal group rounded-2xl bg-white/95 dark:bg-[#0A1628]/94 border transition-all duration-200 cursor-pointer p-4 sm:p-5 ${
        isSelected || isSpeechSynced
          ? 'border-[#2563EB] dark:border-[#22D3EE] shadow-[0_16px_36px_-18px_rgba(37,99,235,0.34)] dark:shadow-[0_18px_42px_-16px_rgba(6,182,212,0.36)]'
          : 'border-[#EAEAEA] dark:border-[#1E3354] hover:border-[#2563EB]/45 dark:hover:border-[#06B6D4]/50'
      }`}
    >
      {/* Top unboxed classification row */}
      <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#76767C] dark:text-slate-400">
        <div className="flex items-center gap-1.5 min-w-0 truncate">
          <KindIcon className={`w-3.5 h-3.5 shrink-0 ${meta.colorClass}`} />
          <span className={`font-semibold ${meta.colorClass}`}>
            {card.subtitle || sectionLabel}
          </span>
          <span aria-hidden="true">·</span>
          <span
            className={
              card.verification === 'verified'
                ? 'text-[#14B8A6] dark:text-[#2DD4BF]'
                : card.verification === 'estimate'
                ? 'text-[#F59E0B]'
                : ''
            }
          >
            {verificationLabel}
          </span>
          {isSpeechSynced && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#2563EB] dark:text-[#22D3EE] font-semibold">
                Presenting
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleExpand();
          }}
          aria-label={isExpanded ? 'Collapse explanation card' : 'Expand explanation card'}
          className="h-7 w-7 rounded-lg flex items-center justify-center text-[#76767C] dark:text-slate-400 hover:bg-[#F7F7F7] dark:hover:bg-[#0F213B] hover:text-[#111111] dark:hover:text-slate-100 transition-colors shrink-0"
        >
          {isExpanded ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      <h3 className="mt-1.5 text-sm sm:text-[15px] font-semibold leading-snug text-[#111111] dark:text-slate-100">
        {card.title}
      </h3>

      <p className="mt-1.5 text-xs sm:text-[13px] leading-relaxed text-[#4A4A4F] dark:text-slate-300">
        {card.summary}
      </p>

      {/* Level 2 Focus Layer: Process Stepper, Key Points, Mechanism & Practical Example */}
      {(isSelected || isExpanded) && stages.length > 0 && (
        <div
          className="mt-3 pt-3 border-t border-[#EAEAEA] dark:border-[#1E3354] space-y-2.5"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {stages.map((stage, sIdx) => {
              const isStageActive = sIdx === activeStageIdx;
              return (
                <React.Fragment key={stage.id}>
                  <button
                    type="button"
                    onClick={() => setActiveStageIdx(sIdx)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 flex items-center gap-1 ${
                      isStageActive
                        ? 'bg-[#0F213B] dark:bg-[#2563EB] text-white'
                        : 'bg-[#F7F9FC] dark:bg-[#0F213B]/65 text-[#4A4A4F] dark:text-slate-300 hover:bg-[#EAEAEA] dark:hover:bg-[#173055]'
                    }`}
                  >
                    <span className="font-mono tabular-nums opacity-80">
                      {stage.stepNumber || sIdx + 1}.
                    </span>
                    <span className="truncate max-w-[110px]">{stage.title}</span>
                  </button>
                  {sIdx + 1 < stages.length && (
                    <ArrowRight className="w-3 h-3 text-[#8E8E95] dark:text-slate-500 shrink-0" />
                  )}
                </React.Fragment>
              );
            })}
          </div>

          {activeStage && (
            <div className="rounded-xl bg-[#F7F9FC] dark:bg-[#0F213B]/75 px-3 py-2.5 text-xs">
              <div className="font-semibold text-[#111111] dark:text-slate-100">
                {activeStage.title}
              </div>
              <p className="mt-0.5 leading-relaxed text-[#4A4A4F] dark:text-slate-300">
                {activeStage.detail}
              </p>
              {(activeStage.inputs || activeStage.outputs) && (
                <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#76767C] dark:text-slate-400">
                  {activeStage.inputs && (
                    <span>
                      <strong className="text-[#2563EB] dark:text-[#22D3EE]">In:</strong>{' '}
                      {activeStage.inputs}
                    </span>
                  )}
                  {activeStage.outputs && (
                    <span>
                      <strong className="text-[#14B8A6] dark:text-[#2DD4BF]">Out:</strong>{' '}
                      {activeStage.outputs}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Key Points (Level 2 Focus) */}
      {(isSelected || isExpanded) && card.keyPoints && card.keyPoints.length > 0 && (
        <ul className="mt-3 pt-3 border-t border-[#EAEAEA] dark:border-[#1E3354] space-y-1.5">
          {card.keyPoints.slice(0, isExpanded ? 4 : 2).map((pt, idx) => (
            <li
              key={idx}
              className="text-xs leading-relaxed text-[#4A4A4F] dark:text-slate-300 flex items-start gap-2"
            >
              <span className="font-mono text-[11px] text-[#2563EB] dark:text-[#22D3EE] mt-0.5 select-none">
                {String(idx + 1).padStart(2, '0')}
              </span>
              <span>{pt}</span>
            </li>
          ))}
        </ul>
      )}

      {/* Underlying Mechanism / Why It Works (Level 2 Focus) */}
      {(isSelected || isExpanded) && card.mechanismNote && (
        <div className="mt-3 rounded-xl bg-[#F7F9FC] dark:bg-[#0F213B]/80 border border-[#2563EB]/20 dark:border-[#22D3EE]/25 px-3 py-2 text-xs">
          <div className="text-[11px] font-semibold text-[#2563EB] dark:text-[#22D3EE]">
            Why this works
          </div>
          <p className="mt-0.5 leading-relaxed text-[#4A4A4F] dark:text-slate-200">
            {card.mechanismNote}
          </p>
        </div>
      )}

      {/* Practical Example framing (Level 2 Focus) */}
      {(isSelected || isExpanded) && card.exampleText && (
        <div className="mt-3 rounded-xl bg-[#FFFBEB]/80 dark:bg-[#0F213B]/80 border border-[#F59E0B]/25 px-3 py-2 text-xs">
          <div className="text-[11px] font-semibold text-[#D97706] dark:text-[#FBBF24]">
            Practical example
          </div>
          <p className="mt-0.5 leading-relaxed text-[#4A4A4F] dark:text-slate-200">
            {card.exampleText}
          </p>
        </div>
      )}

      {/* Quantitative metrics strip (Always visible primary KPI on Level 1, full grid on Focus/Expanded) */}
      {card.metrics && card.metrics.length > 0 && (
        <div className="mt-3 pt-3 border-t border-[#EAEAEA] dark:border-[#1E3354] grid grid-cols-2 gap-3">
          {card.metrics.slice(0, isSelected || isExpanded ? 4 : 2).map((metric, idx) => (
            <div key={idx} className="min-w-0">
              <div className="text-[11px] text-[#76767C] dark:text-slate-400 truncate">
                {metric.label}
              </div>
              <div className="mt-0.5 flex items-baseline gap-1.5">
                <span className="text-sm font-semibold font-mono tabular-nums text-[#111111] dark:text-slate-100">
                  {metric.value}
                </span>
                {metric.delta && (
                  <span className="text-[11px] font-mono tabular-nums text-[#2563EB] dark:text-[#22D3EE]">
                    {metric.delta}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Expanded Details, Deeper Insights & Uncertainty */}
      {isExpanded && (
        <div className="mt-3 pt-3 border-t border-[#EAEAEA] dark:border-[#1E3354] space-y-2.5">
          {card.details && card.details.length > 0 && (
            <ul className="space-y-1.5">
              {card.details.map((detail, idx) => (
                <li
                  key={idx}
                  className="text-xs leading-relaxed text-[#4A4A4F] dark:text-slate-300 flex items-start gap-2"
                >
                  <span className="text-[#8E8E95] dark:text-slate-500 select-none">—</span>
                  <span>{detail}</span>
                </li>
              ))}
            </ul>
          )}

          {card.deeperInsights && card.deeperInsights.length > 0 && (
            <div className="space-y-1 pt-0.5">
              <div className="text-[11px] font-semibold text-[#76767C] dark:text-slate-400">
                Deeper insights & edge cases
              </div>
              <ul className="space-y-1">
                {card.deeperInsights.map((insight, idx) => (
                  <li
                    key={idx}
                    className="text-xs leading-relaxed text-[#4A4A4F] dark:text-slate-300 flex items-start gap-2"
                  >
                    <span className="text-[#2563EB] dark:text-[#22D3EE] select-none">•</span>
                    <span>{insight}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {card.uncertaintyNote && (
            <p className="text-[11px] leading-relaxed text-[#F59E0B]">
              Note: {card.uncertaintyNote}
            </p>
          )}

          {linkedSources.length > 0 && (
            <div className="flex flex-wrap gap-3 pt-0.5">
              {linkedSources.map((src, idx) => (
                <a
                  key={idx}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2563EB] dark:text-[#22D3EE] hover:underline"
                >
                  <span className="truncate max-w-[180px]">{src.title}</span>
                  <ArrowUpRight className="w-3 h-3 shrink-0" />
                </a>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Card Teaching Actions (always visible on selected/expanded card for crisp 1-tap control) */}
      {(isSelected || isExpanded) && (
        <div
          className="mt-3 pt-2.5 border-t border-[#EAEAEA] dark:border-[#1E3354] flex flex-wrap items-center justify-between gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onExplainerAction('simpler', card)}
              className="px-2 py-1 rounded-lg bg-[#F7F9FC] dark:bg-[#0F213B] hover:bg-[#EAEAEA] dark:hover:bg-[#173055] text-[11px] font-medium text-[#4A4A4F] dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              Simpler
            </button>
            <button
              type="button"
              onClick={() => onExplainerAction('example', card)}
              className="px-2 py-1 rounded-lg bg-[#F7F9FC] dark:bg-[#0F213B] hover:bg-[#EAEAEA] dark:hover:bg-[#173055] text-[11px] font-medium text-[#4A4A4F] dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              Example
            </button>
            <button
              type="button"
              onClick={() => onExplainerAction('compare', card)}
              className="px-2 py-1 rounded-lg bg-[#F7F9FC] dark:bg-[#0F213B] hover:bg-[#EAEAEA] dark:hover:bg-[#173055] text-[11px] font-medium text-[#4A4A4F] dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              Compare
            </button>
          </div>

          <button
            type="button"
            onClick={() => onExplainerAction('deeper', card)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0F213B] dark:bg-[#2563EB] hover:opacity-90 text-[11px] font-medium text-white transition-opacity whitespace-nowrap shrink-0"
          >
            <MessageSquare className="w-3 h-3" />
            <span>Explain deeper</span>
          </button>
        </div>
      )}
    </article>
  );
};
