import React from 'react';
import { ArrowUpRight, ChevronDown, ChevronUp, MessageSquare } from 'lucide-react';
import { PresentationCard, PresentationSource } from '../types';

interface InteractiveInformationCardProps {
  card: PresentationCard;
  sources: PresentationSource[];
  isSelected: boolean;
  isExpanded: boolean;
  onSelect: () => void;
  onToggleExpand: () => void;
  onAskAboutCard: (card: PresentationCard) => void;
}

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

  return (
    <article
      onClick={onSelect}
      className={`group rounded-2xl bg-white/95 dark:bg-[#161618]/95 border transition-all duration-200 cursor-pointer p-4 sm:p-5 ${
        isSelected
          ? 'border-[#647F9B] dark:border-[#7894B2] shadow-[0_14px_34px_-16px_rgba(17,17,17,0.16)] dark:shadow-[0_18px_40px_-16px_rgba(0,0,0,0.75)]'
          : 'border-[#EAEAEA] dark:border-zinc-800 hover:border-[#A6A6A6] dark:hover:border-zinc-700'
      }`}
    >
      {/* Clean unboxed metadata row */}
      <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#76767C] dark:text-zinc-400">
        <div className="flex items-center gap-1.5 min-w-0 truncate">
          <span className="capitalize">{card.subtitle || card.kind}</span>
          <span aria-hidden="true">·</span>
          <span
            className={
              card.verification === 'verified'
                ? 'text-[#647F9B] dark:text-[#7894B2]'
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
          className="h-7 w-7 rounded-lg flex items-center justify-center text-[#76767C] dark:text-zinc-400 hover:bg-[#F7F7F7] dark:hover:bg-zinc-800 hover:text-[#111111] dark:hover:text-zinc-100 transition-colors shrink-0"
        >
          {isExpanded ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      <h3 className="mt-1.5 text-sm sm:text-[15px] font-semibold leading-snug text-[#111111] dark:text-zinc-100">
        {card.title}
      </h3>

      <p className="mt-1.5 text-xs sm:text-[13px] leading-relaxed text-[#4A4A4F] dark:text-zinc-300">
        {card.summary}
      </p>

      {/* Metrics grid (strictly tabular-nums, no nested card borders) */}
      {card.metrics && card.metrics.length > 0 && (
        <div className="mt-3 pt-3 border-t border-[#EAEAEA] dark:border-zinc-800 grid grid-cols-2 gap-3">
          {card.metrics.slice(0, 4).map((metric, idx) => (
            <div key={idx} className="min-w-0">
              <div className="text-[11px] text-[#76767C] dark:text-zinc-400 truncate">
                {metric.label}
              </div>
              <div className="mt-0.5 flex items-baseline gap-1.5">
                <span className="text-sm font-semibold font-mono tabular-nums text-[#111111] dark:text-zinc-100">
                  {metric.value}
                </span>
                {metric.delta && (
                  <span className="text-[11px] font-mono tabular-nums text-[#647F9B] dark:text-[#7894B2]">
                    {metric.delta}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Expanded details & source attribution */}
      {isExpanded && (
        <div className="mt-3 pt-3 border-t border-[#EAEAEA] dark:border-zinc-800 space-y-2.5">
          {card.details && card.details.length > 0 && (
            <ul className="space-y-1.5">
              {card.details.map((detail, idx) => (
                <li
                  key={idx}
                  className="text-xs leading-relaxed text-[#4A4A4F] dark:text-zinc-300 flex items-start gap-2"
                >
                  <span className="text-[#A6A6A6] dark:text-zinc-500 select-none">
                    —
                  </span>
                  <span>{detail}</span>
                </li>
              ))}
            </ul>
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
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#647F9B] dark:text-[#7894B2] hover:underline"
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F7F7F7] dark:bg-zinc-800 hover:bg-[#EAEAEA] dark:hover:bg-zinc-700 text-xs font-medium text-[#111111] dark:text-zinc-100 transition-colors whitespace-nowrap shrink-0"
            >
              <MessageSquare className="w-3 h-3" />
              <span>Explain this card</span>
            </button>
          </div>
        </div>
      )}
    </article>
  );
};
