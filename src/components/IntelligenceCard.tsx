import React, { useEffect, useState } from 'react';
import { IntelligenceEvent } from '../types';
import { Sparkles, Brain, ShieldAlert, Cpu, Lightbulb, X } from 'lucide-react';

interface IntelligenceCardProps {
  event: IntelligenceEvent;
  onDismiss: (id: string) => void;
  onOpenDetails: (event: IntelligenceEvent) => void;
}

export const IntelligenceCard: React.FC<IntelligenceCardProps> = ({
  event,
  onDismiss,
  onOpenDetails,
}) => {
  const [isPaused, setIsPaused] = useState(false);
  const [progress, setProgress] = useState(100);

  useEffect(() => {
    if (event.isImportant || isPaused) return;

    const duration = 8000; // 8 seconds
    const interval = 100;
    const step = (interval / duration) * 100;

    const timer = setInterval(() => {
      setProgress((prev) => {
        const next = prev - step;
        if (next <= 0) {
          clearInterval(timer);
          setTimeout(() => onDismiss(event.id), 0);
          return 0;
        }
        return next;
      });
    }, interval);

    return () => clearInterval(timer);
  }, [event.id, event.isImportant, isPaused, onDismiss]);

  const getIcon = () => {
    switch (event.category) {
      case 'insight':
        return <Lightbulb className="w-4 h-4 text-amber-500" />;
      case 'memory':
        return <Brain className="w-4 h-4 text-indigo-500" />;
      case 'alert':
        return <ShieldAlert className="w-4 h-4 text-red-500" />;
      case 'integration':
        return <Cpu className="w-4 h-4 text-emerald-500" />;
      default:
        return <Sparkles className="w-4 h-4 text-blue-500" />;
    }
  };

  const getPositionClasses = () => {
    switch (event.position) {
      case 'upper-left':
        return 'top-20 left-6 sm:left-12';
      case 'upper-right':
        return 'top-20 right-6 sm:right-12';
      case 'lower-left':
        return 'bottom-24 left-6 sm:left-12';
      case 'lower-right':
        return 'bottom-24 right-20 sm:right-24';
      default:
        return 'top-20 right-6 sm:right-12';
    }
  };

  return (
    <div
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className={`absolute z-40 w-72 sm:w-80 bg-white/85 dark:bg-zinc-900/85 backdrop-blur-2xl border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-4 shadow-2xl transition-all duration-500 animate-in fade-in zoom-in-95 ${getPositionClasses()}`}
    >
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center">
            {getIcon()}
          </div>
          <div>
            <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
              {event.title}
            </h4>
            <span className="text-[10px] text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">
              {event.category}
            </span>
          </div>
        </div>
        <button
          onClick={() => onDismiss(event.id)}
          className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          title="Dismiss"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed mb-3 line-clamp-3">
        {event.description}
      </p>

      <div className="flex items-center justify-between pt-2 border-t border-zinc-100 dark:border-zinc-800/60">
        <button
          onClick={() => onOpenDetails(event)}
          className="text-xs font-medium text-zinc-900 dark:text-zinc-100 hover:underline"
        >
          {event.actionLabel || 'View details'}
        </button>
        <span className="text-[10px] text-zinc-400 font-mono">
          {new Date(event.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </span>
      </div>

      {!event.isImportant && (
        <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-zinc-100 dark:bg-zinc-800 rounded-b-2xl overflow-hidden">
          <div
            className="h-full bg-zinc-400 dark:bg-zinc-600 transition-all duration-100 linear"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}
    </div>
  );
};
