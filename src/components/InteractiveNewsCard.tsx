import React, { useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  MessageSquare,
} from 'lucide-react';
import { NewsArticleItem } from '../types';
import { NewsPresentationEngine } from '../engines/NewsPresentationEngine';

interface InteractiveNewsCardProps {
  article: NewsArticleItem;
  isSelected: boolean;
  isExpanded: boolean;
  onSelect: () => void;
  onToggleExpand: () => void;
  onAskAboutArticle: (article: NewsArticleItem) => void;
}

export const InteractiveNewsCard: React.FC<InteractiveNewsCardProps> = ({
  article,
  isSelected,
  isExpanded,
  onSelect,
  onToggleExpand,
  onAskAboutArticle,
}) => {
  const [imageFailed, setImageFailed] = useState(false);
  const showVerifiedImage = Boolean(article.imageUrl && !imageFailed);
  const domainLabel = NewsPresentationEngine.getDomainLabel(article.url);

  return (
    <article
      onClick={onSelect}
      className={`rounded-2xl border transition-all duration-200 cursor-pointer overflow-hidden ${
        isSelected
          ? 'bg-white dark:bg-[#0A1628]/92 border-[#2563EB] dark:border-[#22D3EE] shadow-[0_8px_24px_rgba(37,99,235,0.14)] dark:shadow-[0_12px_30px_rgba(6,182,212,0.22)]'
          : 'bg-white dark:bg-[#0A1628]/88 border-[#EAEAEA] dark:border-[#1E3354] hover:border-[#2563EB]/45 dark:hover:border-[#06B6D4]/50'
      }`}
    >
      {/* Verified Editorial Media (only displayed if real og:image was retrieved & loads cleanly) */}
      {showVerifiedImage && (
        <div className="relative w-full h-36 sm:h-40 bg-[#F0F1F3] dark:bg-zinc-900 overflow-hidden border-b border-[#EAEAEA] dark:border-zinc-800">
          <img
            src={article.imageUrl}
            alt={article.headline}
            referrerPolicy="no-referrer"
            loading="lazy"
            onError={() => setImageFailed(true)}
            className="w-full h-full object-cover"
          />
        </div>
      )}

      <div className="p-4 sm:p-5">
        {/* Clean Unboxed Editorial Metadata */}
        <div className="flex items-center justify-between gap-2 text-[11px] text-[#76767C] dark:text-zinc-400">
          <div className="flex items-center gap-1.5 min-w-0 truncate">
            <span className="font-semibold text-[#111111] dark:text-zinc-200 truncate">
              {article.publisher}
            </span>
            {article.publishedDate && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums truncate">{article.publishedDate}</span>
              </>
            )}
            {!article.publishedDate && domainLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate">{domainLabel}</span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleExpand();
            }}
            aria-label={isExpanded ? 'Collapse full story' : 'Expand full story'}
            className="p-1 text-[#76767C] hover:text-[#111111] dark:hover:text-zinc-100 transition-colors shrink-0"
          >
            {isExpanded ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Clickable Headline */}
        <h3
          onClick={(e) => {
            e.stopPropagation();
            onToggleExpand();
          }}
          className="mt-1.5 text-sm sm:text-[15px] font-semibold leading-snug text-[#111111] dark:text-zinc-100 hover:text-[#647F9B] dark:hover:text-[#7894B2] transition-colors"
        >
          {article.headline}
        </h3>

        <p className="mt-2 text-xs sm:text-[13px] leading-relaxed text-[#4A4A4F] dark:text-zinc-300">
          {article.summary}
        </p>

        {/* Preview of first 2 confirmed facts when collapsed */}
        {!isExpanded && article.confirmedFacts.length > 0 && (
          <ul className="mt-3 pt-2.5 border-t border-[#EAEAEA] dark:border-zinc-800 space-y-1.5">
            {article.confirmedFacts.slice(0, 2).map((fact, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2 text-xs leading-relaxed text-[#4A4A4F] dark:text-zinc-300"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-[#647F9B] dark:text-[#7894B2] shrink-0 mt-0.5" />
                <span>{fact}</span>
              </li>
            ))}
          </ul>
        )}

        {/* Expanded Full Editorial Breakdown */}
        {isExpanded && (
          <div className="mt-3.5 pt-3 border-t border-[#EAEAEA] dark:border-zinc-800 space-y-3.5">
            {article.confirmedFacts.length > 0 && (
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#647F9B] dark:text-[#7894B2] mb-1.5">
                  Confirmed Reporting
                </div>
                <ul className="space-y-1.5">
                  {article.confirmedFacts.map((fact, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 text-xs leading-relaxed text-[#111111] dark:text-zinc-200"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#647F9B] dark:text-[#7894B2] shrink-0 mt-0.5" />
                      <span>{fact}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {article.analysisPoints && article.analysisPoints.length > 0 && (
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#76767C] dark:text-zinc-400 mb-1.5">
                  Analysis & Context
                </div>
                <ul className="space-y-1.5">
                  {article.analysisPoints.map((pt, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 text-xs leading-relaxed text-[#4A4A4F] dark:text-zinc-300"
                    >
                      <span className="mt-1.5 w-1 h-1 rounded-full bg-[#A6A6A6] shrink-0" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {article.uncertaintyNote && (
              <div className="p-2.5 rounded-xl bg-[#F7F7F7] dark:bg-zinc-900 border border-[#EAEAEA] dark:border-zinc-800 flex items-start gap-2">
                <HelpCircle className="w-3.5 h-3.5 text-[#76767C] shrink-0 mt-0.5" />
                <p className="text-[11px] leading-relaxed text-[#4A4A4F] dark:text-zinc-300">
                  <span className="font-medium text-[#111111] dark:text-zinc-200">
                    Open uncertainty:{' '}
                  </span>
                  {article.uncertaintyNote}
                </p>
              </div>
            )}

            {article.relatedDevelopments && article.relatedDevelopments.length > 0 && (
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#76767C] dark:text-zinc-400 mb-1.5">
                  Related Developments
                </div>
                <ul className="space-y-1">
                  {article.relatedDevelopments.map((rel, idx) => (
                    <li
                      key={idx}
                      className="text-xs leading-relaxed text-[#4A4A4F] dark:text-zinc-400"
                    >
                      · {rel}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* Footer Actions */}
        <div className="mt-3.5 pt-2.5 border-t border-[#EAEAEA] dark:border-zinc-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onAskAboutArticle(article);
              }}
              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#647F9B] dark:text-[#7894B2] hover:underline whitespace-nowrap"
            >
              <MessageSquare className="w-3 h-3" />
              <span>Explain article</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleExpand();
              }}
              className="text-[11px] font-medium text-[#76767C] dark:text-zinc-400 hover:text-[#111111] dark:hover:text-zinc-100 whitespace-nowrap"
            >
              {isExpanded ? 'Show less' : 'Full breakdown'}
            </button>
          </div>

          {article.url && (
            <a
              href={article.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#111111] dark:text-zinc-200 hover:text-[#647F9B] dark:hover:text-[#7894B2] whitespace-nowrap"
            >
              <span>Read source</span>
              <ArrowUpRight className="w-3 h-3" />
            </a>
          )}
        </div>
      </div>
    </article>
  );
};
