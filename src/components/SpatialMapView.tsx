import React, { useState } from 'react';
import { ArrowUpRight, MessageSquare } from 'lucide-react';
import { MapRegionPoint, Theme } from '../types';

interface SpatialMapViewProps {
  points: MapRegionPoint[];
  theme: Theme;
  onExplainLocation: (prompt: string) => void;
}

export const SpatialMapView: React.FC<SpatialMapViewProps> = ({
  points,
  theme,
  onExplainLocation,
}) => {
  const [selectedId, setSelectedId] = useState<string>(points[0]?.id || '');
  if (!points || points.length === 0) return null;

  const activePoint = points.find((p) => p.id === selectedId) || points[0];

  // Equirectangular projection to SVG 540x240
  const project = (lat: number, lng: number) => {
    const x = ((lng + 180) / 360) * 540;
    const y = ((90 - lat) / 180) * 240;
    return { x, y };
  };

  const gridStroke = theme === 'dark' ? '#27272A' : '#EAEAEA';
  const landmassFill = theme === 'dark' ? '#222227' : '#EFEFEF';
  const markerFill = theme === 'dark' ? '#F4F4F5' : '#111111';
  const activeFill = theme === 'dark' ? '#7894B2' : '#647F9B';

  return (
    <div className="rounded-2xl bg-white/95 dark:bg-[#161618]/95 border border-[#EAEAEA] dark:border-zinc-800 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm sm:text-base font-semibold text-[#111111] dark:text-zinc-100">
          Geographic Distribution
        </h3>
        <span className="text-[11px] font-mono tabular-nums text-[#76767C] dark:text-zinc-400">
          {points.length} {points.length === 1 ? 'region' : 'regions'}
        </span>
      </div>

      <div className="mt-3 rounded-xl overflow-hidden border border-[#EAEAEA] dark:border-zinc-800 bg-[#FAFAFA] dark:bg-[#121215]">
        <svg viewBox="0 0 540 240" className="w-full h-auto block" role="img" aria-label="Geographic map">
          {/* Latitude / Longitude hairlines */}
          {[40, 80, 120, 160, 200].map((y) => (
            <line key={`lat_${y}`} x1="0" y1={y} x2="540" y2={y} stroke={gridStroke} strokeWidth="0.75" />
          ))}
          {[90, 180, 270, 360, 450].map((x) => (
            <line key={`lng_${x}`} x1={x} y1="0" x2={x} y2="240" stroke={gridStroke} strokeWidth="0.75" />
          ))}

          {/* Simplified schematic continental silhouettes */}
          <path
            d="M45 48 L145 42 L175 72 L135 112 L95 106 L72 82 Z M138 124 L182 132 L195 178 L162 214 L142 184 Z M245 46 L310 42 L322 76 L285 90 L252 82 Z M248 96 L316 98 L335 152 L298 192 L262 178 L248 134 Z M318 46 L455 44 L478 86 L430 124 L372 130 L328 96 Z M418 154 L474 156 L486 190 L446 202 L416 184 Z"
            fill={landmassFill}
          />

          {/* Plotted real location markers */}
          {points.map((pt) => {
            const { x, y } = project(pt.lat, pt.lng);
            const isSelected = pt.id === activePoint.id;
            return (
              <g
                key={pt.id}
                onClick={() => setSelectedId(pt.id)}
                className="cursor-pointer"
              >
                <circle cx={x} cy={y} r={14} fill="transparent" />
                {isSelected && (
                  <circle
                    cx={x}
                    cy={y}
                    r={10}
                    fill={activeFill}
                    opacity={0.22}
                  />
                )}
                <circle
                  cx={x}
                  cy={y}
                  r={isSelected ? 5.5 : 4}
                  fill={isSelected ? activeFill : markerFill}
                />
                <text
                  x={x}
                  y={y - 9}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight={isSelected ? 600 : 500}
                  fill={theme === 'dark' ? '#E4E4E7' : '#111111'}
                >
                  {pt.name}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Selected Location Detail */}
      <div className="mt-3 pt-3 border-t border-[#EAEAEA] dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-[#111111] dark:text-zinc-100">
              {activePoint.name}
            </span>
            <span className="text-[#76767C] dark:text-zinc-400">
              · {activePoint.region}
            </span>
            {activePoint.metricLabel && (
              <span className="font-mono tabular-nums text-[#647F9B] dark:text-[#7894B2]">
                · {activePoint.metricLabel}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-[#4A4A4F] dark:text-zinc-300">
            {activePoint.detail}
          </p>
          {activePoint.sourceUrl && (
            <a
              href={activePoint.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#647F9B] dark:text-[#7894B2] hover:underline"
            >
              <span>View regional source</span>
              <ArrowUpRight className="w-3 h-3" />
            </a>
          )}
        </div>

        <button
          type="button"
          onClick={() =>
            onExplainLocation(
              `Explain the findings for ${activePoint.name} (${activePoint.region}).`
            )
          }
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F7F7F7] dark:bg-zinc-800 hover:bg-[#EAEAEA] dark:hover:bg-zinc-700 text-xs font-medium text-[#111111] dark:text-zinc-100 transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
        >
          <MessageSquare className="w-3 h-3" />
          <span>Explain region</span>
        </button>
      </div>
    </div>
  );
};
