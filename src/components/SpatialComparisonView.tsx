import React from 'react';
import { MessageSquare } from 'lucide-react';
import { PresentationComparison } from '../types';

interface SpatialComparisonViewProps {
  comparison: PresentationComparison;
  onAskComparison: (prompt: string) => void;
}

export const SpatialComparisonView: React.FC<SpatialComparisonViewProps> = ({
  comparison,
  onAskComparison,
}) => {
  return (
    <div className="rounded-2xl bg-white/95 dark:bg-[#161618]/95 border border-[#EAEAEA] dark:border-zinc-800 p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm sm:text-base font-semibold text-[#111111] dark:text-zinc-100">
            {comparison.title}
          </h3>
          {comparison.summary && (
            <p className="mt-0.5 text-xs text-[#76767C] dark:text-zinc-400">
              {comparison.summary}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() =>
            onAskComparison(
              `Explain the key trade-offs in "${comparison.title}" concisely.`
            )
          }
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F7F7F7] dark:bg-zinc-800 hover:bg-[#EAEAEA] dark:hover:bg-zinc-700 text-xs font-medium text-[#111111] dark:text-zinc-100 transition-colors whitespace-nowrap shrink-0"
        >
          <MessageSquare className="w-3 h-3" />
          <span>Summarize trade-offs</span>
        </button>
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[#EAEAEA] dark:border-zinc-800">
              {comparison.columns.map((col, idx) => (
                <th
                  key={idx}
                  className="py-2 pr-4 text-[11px] font-semibold text-[#76767C] dark:text-zinc-400 whitespace-nowrap"
                >
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAEAEA] dark:divide-zinc-800/80">
            {comparison.rows.map((row, rowIdx) => (
              <tr key={rowIdx}>
                <td className="py-2.5 pr-4 text-xs font-medium text-[#111111] dark:text-zinc-100 whitespace-nowrap">
                  {row.attribute}
                </td>
                {comparison.columns.slice(1).map((_, colOffset) => {
                  const val =
                    row.values[colOffset + 1] ??
                    row.values[colOffset] ??
                    '—';
                  const isHighlighted = row.winnerIndex === colOffset + 1;
                  return (
                    <td
                      key={colOffset}
                      className={`py-2.5 pr-4 text-xs tabular-nums ${
                        isHighlighted
                          ? 'font-semibold text-[#647F9B] dark:text-[#7894B2]'
                          : 'text-[#4A4A4F] dark:text-zinc-300'
                      }`}
                    >
                      {val}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
