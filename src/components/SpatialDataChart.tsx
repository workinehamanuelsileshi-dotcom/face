import React, { useEffect, useState } from 'react';
import { ArrowUpRight, MessageSquare } from 'lucide-react';
import {
  ChartSeriesPoint,
  PresentationChart,
  PresentationSource,
  Theme,
} from '../types';

interface SpatialDataChartProps {
  chart: PresentationChart;
  sources: PresentationSource[];
  theme: Theme;
  selectedPoint: ChartSeriesPoint | null;
  onSelectPoint: (point: ChartSeriesPoint) => void;
  onExplainPoint: (point: ChartSeriesPoint) => void;
}

export const SpatialDataChart: React.FC<SpatialDataChartProps> = ({
  chart,
  sources,
  theme,
  selectedPoint,
  onSelectPoint,
  onExplainPoint,
}) => {
  const [revealFactor, setRevealFactor] = useState(0);
  const points = chart.data;

  useEffect(() => {
    setRevealFactor(0);
    const id = requestAnimationFrame(() => {
      setRevealFactor(1);
    });
    return () => cancelAnimationFrame(id);
  }, [chart.id, points.length]);

  if (!points || points.length === 0) return null;

  const maxVal = Math.max(...points.map((p) => p.value), 1);
  const activePoint = selectedPoint || points[0];
  const activeSource =
    typeof activePoint.sourceIndex === 'number'
      ? sources[activePoint.sourceIndex]
      : undefined;

  const svgWidth = 480;
  const svgHeight = 200;
  const padLeft = 36;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 34;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const isLine = chart.kind === 'line';
  const gridColor = theme === 'dark' ? '#1E3354' : '#EAEAEA';
  const textColor = theme === 'dark' ? '#94A3B8' : '#76767C';
  const baseFill = theme === 'dark' ? '#1E3A5F' : '#CBD5E1';
  const accentFill = theme === 'dark' ? '#22D3EE' : '#2563EB';
  const lineStroke = theme === 'dark' ? '#38BDF8' : '#2563EB';

  return (
    <div className="animate-card-reveal rounded-2xl bg-white/95 dark:bg-[#0A1628]/92 border border-[#EAEAEA] dark:border-[#1E3354] p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm sm:text-base font-semibold text-[#111111] dark:text-zinc-100">
            {chart.title}
          </h3>
          {chart.subtitle && (
            <p className="mt-0.5 text-xs text-[#76767C] dark:text-zinc-400">
              {chart.subtitle}
            </p>
          )}
        </div>
        {chart.yAxisLabel && (
          <span className="text-[11px] font-mono text-[#76767C] dark:text-zinc-400 whitespace-nowrap shrink-0">
            {chart.yAxisLabel}
          </span>
        )}
      </div>

      {/* Interactive SVG Visualization */}
      <div className="mt-3">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="w-full h-auto overflow-visible select-none"
          role="img"
          aria-label={chart.title}
        >
          {/* Horizontal hairline grid */}
          {[0, 0.5, 1].map((t, i) => {
            const y = padTop + plotH * (1 - t);
            const labelVal = Math.round(maxVal * t);
            return (
              <g key={i}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={svgWidth - padRight}
                  y2={y}
                  stroke={gridColor}
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 6}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="10"
                  fill={textColor}
                  className="font-mono tabular-nums"
                >
                  {labelVal}
                </text>
              </g>
            );
          })}

          {isLine ? (
            <>
              <polyline
                fill="none"
                stroke={lineStroke}
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={points
                  .map((pt, idx) => {
                    const x =
                      padLeft +
                      (points.length === 1
                        ? plotW / 2
                        : (idx / (points.length - 1)) * plotW);
                    const y = padTop + plotH * (1 - pt.value / maxVal);
                    return `${x},${y}`;
                  })
                  .join(' ')}
              />
              {points.map((pt, idx) => {
                const x =
                  padLeft +
                  (points.length === 1
                    ? plotW / 2
                    : (idx / (points.length - 1)) * plotW);
                const y = padTop + plotH * (1 - pt.value / maxVal);
                const isActive = activePoint.id === pt.id;
                return (
                  <g
                    key={pt.id}
                    onClick={() => onSelectPoint(pt)}
                    className="cursor-pointer"
                  >
                    <circle cx={x} cy={y} r={14} fill="transparent" />
                    <circle
                      cx={x}
                      cy={y}
                      r={isActive ? 6 : 4.2}
                      fill={isActive ? accentFill : lineStroke}
                    />
                    <text
                      x={x}
                      y={svgHeight - 10}
                      textAnchor="middle"
                      fontSize="10"
                      fill={isActive ? (theme === 'dark' ? '#F4F4F5' : '#111111') : textColor}
                      fontWeight={isActive ? 600 : 400}
                    >
                      {pt.label.slice(0, 10)}
                    </text>
                  </g>
                );
              })}
            </>
          ) : (
            points.map((pt, idx) => {
              const slotW = plotW / points.length;
              const barW = Math.min(44, slotW * 0.56);
              const x = padLeft + idx * slotW + (slotW - barW) / 2;
              const fullBarH = Math.max(4, (pt.value / maxVal) * plotH);
              const barH = Math.max(2, fullBarH * revealFactor);
              const y = padTop + plotH - barH;
              const isActive = activePoint.id === pt.id;

              return (
                <g
                  key={pt.id}
                  onClick={() => onSelectPoint(pt)}
                  className="cursor-pointer"
                >
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={barH}
                    rx={5}
                    fill={isActive ? accentFill : baseFill}
                    style={{ transition: 'all 520ms cubic-bezier(0.22, 1, 0.36, 1)' }}
                  />
                  <text
                    x={x + barW / 2}
                    y={y - 6}
                    textAnchor="middle"
                    fontSize="10"
                    fill={isActive ? (theme === 'dark' ? '#F4F4F5' : '#111111') : textColor}
                    fontWeight={isActive ? 600 : 500}
                    className="font-mono tabular-nums"
                  >
                    {pt.formattedValue || `${pt.value}${pt.unit || ''}`}
                  </text>
                  <text
                    x={x + barW / 2}
                    y={svgHeight - 10}
                    textAnchor="middle"
                    fontSize="10"
                    fill={isActive ? (theme === 'dark' ? '#F4F4F5' : '#111111') : textColor}
                    fontWeight={isActive ? 600 : 400}
                  >
                    {pt.label.slice(0, 11)}
                  </text>
                </g>
              );
            })
          )}
        </svg>
      </div>

      {/* Selected Data Point Inspector */}
      <div className="mt-3 pt-3 border-t border-[#EAEAEA] dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-[#111111] dark:text-zinc-100">
              {activePoint.label}
            </span>
            <span className="font-mono tabular-nums font-semibold text-[#647F9B] dark:text-[#7894B2]">
              {activePoint.formattedValue || `${activePoint.value}${activePoint.unit || ''}`}
            </span>
            <span className="text-[#76767C] dark:text-zinc-400">
              · {activePoint.status === 'verified' ? 'Verified' : 'Estimate'}
            </span>
          </div>
          {activePoint.note && (
            <p className="mt-0.5 text-xs text-[#4A4A4F] dark:text-zinc-300">
              {activePoint.note}
            </p>
          )}
          {activeSource && (
            <a
              href={activeSource.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#647F9B] dark:text-[#7894B2] hover:underline"
            >
              <span>{activeSource.title}</span>
              <ArrowUpRight className="w-3 h-3" />
            </a>
          )}
        </div>

        <button
          type="button"
          onClick={() => onExplainPoint(activePoint)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F7F7F7] dark:bg-zinc-800 hover:bg-[#EAEAEA] dark:hover:bg-zinc-700 text-xs font-medium text-[#111111] dark:text-zinc-100 transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
        >
          <MessageSquare className="w-3 h-3" />
          <span>Explain point</span>
        </button>
      </div>
    </div>
  );
};
