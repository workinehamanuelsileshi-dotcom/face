import React from 'react';
import { RotateCcw, SlidersHorizontal } from 'lucide-react';
import { SpatialSimulationParameter } from '../types';

interface SpatialSimulationControlsProps {
  title?: string;
  parameters: SpatialSimulationParameter[];
  values: Record<string, number>;
  onChangeParam: (paramId: string, value: number) => void;
  onResetAll: () => void;
}

export const SpatialSimulationControls: React.FC<SpatialSimulationControlsProps> = ({
  title = 'Live 3D Simulation Controls',
  parameters,
  values,
  onChangeParam,
  onResetAll,
}) => {
  if (!parameters || parameters.length === 0) {
    return null;
  }

  return (
    <div className="rounded-2xl bg-white dark:bg-[#0A1628] border border-[#EAEAEA] dark:border-[#1E3354] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#111111] dark:text-slate-100">
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#22D3EE]" />
          <span>{title}</span>
        </div>
        <button
          type="button"
          onClick={onResetAll}
          title="Reset simulation parameters"
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F7F9FC] dark:bg-[#0F213B] border border-[#EAEAEA] dark:border-[#1E3354] text-[11px] font-medium text-[#4A4A4F] dark:text-slate-300 hover:bg-[#EAEAEA] dark:hover:bg-[#173055] whitespace-nowrap"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reset</span>
        </button>
      </div>

      <div className="space-y-2.5">
        {parameters.map((param) => {
          const current =
            typeof values[param.id] === 'number' && Number.isFinite(values[param.id])
              ? values[param.id]
              : param.value;

          return (
            <div key={param.id} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <label
                  htmlFor={`sim-param-${param.id}`}
                  className="font-medium text-[#4A4A4F] dark:text-slate-300 truncate"
                >
                  {param.label}
                </label>
                <span className="font-mono tabular-nums font-semibold text-[#2563EB] dark:text-[#22D3EE] shrink-0">
                  {Number.isInteger(param.step) ? current.toFixed(0) : current.toFixed(2)}
                  {param.unit ? ` ${param.unit}` : ''}
                </span>
              </div>
              <input
                id={`sim-param-${param.id}`}
                type="range"
                min={param.min}
                max={param.max}
                step={param.step}
                value={current}
                onChange={(e) => onChangeParam(param.id, Number(e.target.value))}
                className="w-full h-1.5 rounded-lg bg-[#EAEAEA] dark:bg-[#1E3354] accent-[#2563EB] dark:accent-[#22D3EE] cursor-pointer"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
};
