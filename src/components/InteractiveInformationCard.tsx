import React from 'react';
import { ArrowUpRight, ChevronDown, ChevronUp, MessageSquare } from 'lucide-react';
import { CardSemanticCategory, PresentationCard, PresentationSource } from '../types';

interface InteractiveInformationCardProps {
  card: PresentationCard;
  sources: PresentationSource[];
  isSelected: boolean;
  isExpanded: boolean;
  onSelect: () => void;
  onToggleExpand: () => void;
  onAskAboutCard: (card: PresentationCard) => void;
}

const CATEGORY_LABELS: Record<CardSemanticCategory, string> = {
  research: 'Research',
  data: 'Data',
  concept: 'Concept',
  comparison: 'Comparison',
  summary: 'Summary',
  source: 'Source',
};

export const InteractiveInformationCard: React.FC<InteractiveInformationCardProps> = ({
  card,
  sources,
  isSelected,
  isExpanded,
  onSelect,
  onToggleExpand,
  onAskAboutCard,
}) => {
  const verificationLabel =
    card.verification === 'verified'
      ? 'Verified'
      : card.verification === 'unavailable'
      ? 'Live Data Unavailable'
      : 'Estimate';

  const linkedSources = (card.sourceIndices || [])
    .map((idx) => sources[idx])
    .filter(Boolean);

  const categoryLabel = card.cardCategory
    ? CATEGORY_LABELS[card.cardCategory]
    : card.subtitle || card.kind;

  return (
    <article
      onClick={onSelect}
      className={`group rounded-2xl bg-white/95 dark:bg-[#0A1628]/92 border transition-all duration-200 cursor-pointer p-4 sm:p-5 ${
        isSelected
          ? 'border-[#2563EB] dark:border-[#22D3EE] shadow-[0_14px_34px_-16px_rgba(37,99,235,0.28)] dark:shadow-[0_18px_40px_-16px_rgba(6,182,212,0.32)]'
          : 'border-[#EAEAEA] dark:border-[#1E3354] hover:border-[#2563EB]/45 dark:hover:border-[#06B6D4]/50'
      }`}
    >
      {/* Clean unboxed metadata row */}
      <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#76767C] dark:text-slate-400">
        <div className="flex items-center gap-1.5 min-w-0 truncate">
          <span className="font-semibold text-[#2563EB] dark:text-[#22D3EE]">
            {categoryLabel}
          </span>
          {card.subtitle && card.subtitle.toLowerCase() !== categoryLabel.toLowerCase() && (
            <>
              <span aria-hidden="true">·</span>
              <span className="truncate">{card.subtitle}</span>
            </>
          )}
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
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleExpand();
          }}
          aria-label={isExpanded ? 'Collapse card details' : 'Expand card details'}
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

      {/* Metrics grid (Level 1 shows primary pair; Level 2 Focus shows full grid) */}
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

      {/* Structured Key Points (Level 2 Focus) */}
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

      {/* Expanded details, causal mechanism, deeper insights & source attribution */}
      {isExpanded && (
        <div className="mt-3 pt-3 border-t border-[#EAEAEA] dark:border-[#1E3354] space-y-2.5">
          {card.mechanismNote && (
            <div className="rounded-xl bg-[#F7F9FC] dark:bg-[#0F213B]/80 border border-[#2563EB]/20 dark:border-[#22D3EE]/25 px-3 py-2 text-xs">
              <div className="text-[11px] font-semibold text-[#2563EB] dark:text-[#22D3EE]">
                Underlying mechanism
              </div>
              <p className="mt-0.5 leading-relaxed text-[#4A4A4F] dark:text-slate-200">
                {card.mechanismNote}
              </p>
            </div>
          )}

          {card.details && card.details.length > 0 && (
            <ul className="space-y-1.5">
              {card.details.map((detail, idx) => (
                <li
                  key={idx}
                  className="text-xs leading-relaxed text-[#4A4A4F] dark:text-slate-300 flex items-start gap-2"
                >
                  <span className="text-[#8E8E95] dark:text-slate-500 select-none">
                    —
                  </span>
                  <span>{detail}</span>
                </li>
              ))}
            </ul>
          )}

          {card.deeperInsights && card.deeperInsights.length > 0 && (
            <div className="space-y-1 pt-0.5">
              <div className="text-[11px] font-semibold text-[#76767C] dark:text-slate-400">
                Deeper implications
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

          {linkedSources.length > 0 && (
            <div className="flex flex-wrap gap-3 pt-1">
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

          <div className="pt-1 flex justify-end">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onAskAboutCard(card);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F213B] dark:bg-[#2563EB] hover:opacity-90 text-xs font-medium text-white transition-opacity whitespace-nowrap shrink-0"
            >
              <MessageSquare className="w-3 h-3" />
              <span>Go deeper</span>
            </button>
          </div>
        </div>
      )}
    </article>
  );
};
