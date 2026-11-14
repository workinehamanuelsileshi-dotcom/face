import React from 'react';

interface ThoughtBubblesProps {
  isThinking: boolean;
}

export const ThoughtBubbles: React.FC<ThoughtBubblesProps> = ({ isThinking }) => {
  if (!isThinking) return null;

  const thoughts = [
    { text: "Synthesizing context...", position: "-top-16 -left-16 sm:-left-24" },
    { text: "Querying agent tools...", position: "-top-12 -right-16 sm:-right-28" },
    { text: "Analyzing semantics...", position: "-bottom-14 -left-16 sm:-left-28" },
    { text: "Formulating response...", position: "-bottom-12 -right-16 sm:-right-24" },
  ];

  return (
    <div className="absolute inset-0 pointer-events-none flex items-center justify-center z-10">
      {thoughts.map((t, idx) => (
        <div
          key={idx}
          className={`absolute ${t.position} px-3.5 py-1.5 rounded-2xl bg-white/80 dark:bg-zinc-800/80 backdrop-blur-xl border border-zinc-200/60 dark:border-zinc-700/60 shadow-xl text-[11px] font-medium text-zinc-800 dark:text-zinc-200 animate-pulse transition-all duration-700`}
          style={{
            animationDuration: `${2.2 + idx * 0.4}s`,
            animationDelay: `${idx * 0.25}s`,
          }}
        >
          {t.text}
        </div>
      ))}
    </div>
  );
};
