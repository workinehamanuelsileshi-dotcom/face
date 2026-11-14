import React from 'react';
import { SlidersHorizontal, Sparkles } from 'lucide-react';

interface ControlCenterButtonProps {
  onClick: () => void;
  unreadCount?: number;
}

export const ControlCenterButton: React.FC<ControlCenterButtonProps> = ({ onClick, unreadCount = 0 }) => {
  return (
    <button
      onClick={onClick}
      className="fixed bottom-6 right-6 z-40 p-3.5 rounded-2xl bg-white/80 dark:bg-zinc-900/85 backdrop-blur-xl border border-zinc-200/80 dark:border-zinc-800/80 text-zinc-800 dark:text-zinc-200 shadow-xl hover:scale-105 active:scale-95 transition-all flex items-center gap-2 group"
      title="Open Control Center"
      aria-label="Open Control Center"
    >
      <SlidersHorizontal className="w-5 h-5 group-hover:rotate-90 transition-transform duration-300" />
      {unreadCount > 0 && (
        <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-[10px] font-bold flex items-center justify-center shadow-md">
          {unreadCount}
        </span>
      )}
    </button>
  );
};
